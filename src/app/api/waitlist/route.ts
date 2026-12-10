/**
 * Loyalty waitlist signup.
 *
 * Adds the visitor to a Resend contact list and sends a short confirmation email.
 * Resend is only a holding place until the CRM launches: we send one "membership is
 * open" broadcast from the Resend dashboard and people register again themselves.
 * Nothing is stored on this server.
 *
 * Env (see .env.example):
 *   RESEND_API_KEY     required in production
 *   RESEND_SEGMENT_ID  optional, puts contacts in the "Loyalty waitlist" segment
 *   RESEND_FROM        optional, e.g. "Coupé <no-reply@coupecoffee.id>"; no confirmation email without it
 *   RESEND_REPLY_TO    optional, where replies go (e.g. a Gmail); replies are lost if unset
 */

const RESEND = "https://api.resend.com";

const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

/** Small per-IP limiter. Per process, which is fine for one container. */
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(key);
    }
  }
  return recent.length > MAX_PER_WINDOW;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function resend(path: string, body: object, key: string) {
  return fetch(`${RESEND}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}

const SITE_URL = process.env.SITE_URL ?? "https://coupecoffee.id";

function confirmationHtml(firstName: string) {
  return `<!doctype html>
<html><body style="margin:0;background:#f3f0ea;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#1d1b19">
  <table role="presentation" width="100%" style="max-width:480px;margin:0 auto"><tr><td style="background:#e8e3da;padding:40px 32px">
    <img src="${SITE_URL}/email-logo.png" alt="Coupé" width="120" height="56" style="display:block;margin:0 0 28px;border:0;color:#4e3220;font:24px Georgia,serif">
    <p style="margin:0 0 24px;font:12px monospace;letter-spacing:0.1em;color:#8a8172">THE REGULARS</p>
    <h1 style="margin:0 0 16px;font:400 36px Georgia,serif;line-height:1.1">See you soon, ${escapeHtml(firstName)}.</h1>
    <p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#4a443b">You're on the list. We'll send one email the moment Coupé membership opens, with a link to create your account.</p>
    <p style="margin:0;font-size:16px;line-height:1.55;color:#4a443b">Until then, the coffee is waiting.</p>
  </td></tr></table>
</body></html>`;
}

export async function POST(request: Request) {
  // Behind the Cloudflare tunnel the real visitor IP is in CF-Connecting-IP. The app is only
  // reachable through the tunnel, so the header can be trusted; x-forwarded-for is the fallback.
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  if (limited(ip)) return json({ error: "Too many tries. Please wait a few minutes." }, 429);

  let data: Record<string, unknown>;
  try {
    data = await request.json();
  } catch {
    return json({ error: "Something went wrong. Please try again." }, 400);
  }

  // Bots fill every field. Pretend it worked and drop it. Logged so a browser that
  // autofills the trap field by mistake can't make real signups vanish unnoticed.
  if (typeof data.trap === "string" && data.trap !== "") {
    console.warn("[waitlist] dropped: honeypot field was filled");
    return json({ ok: true });
  }

  const name = typeof data.name === "string" ? data.name.trim().slice(0, 80) : "";
  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!name) return json({ error: "Please enter your name." }, 400);
  if (email.length > 254 || !EMAIL.test(email)) {
    return json({ error: "That email doesn't look right." }, 400);
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      console.error("[waitlist] RESEND_API_KEY is not set; signup was not saved");
      return json({ error: "Signups are unavailable right now. Please try again later." }, 503);
    }
    console.warn(`[waitlist] no RESEND_API_KEY, dev mode: pretending to save ${email}`);
    return json({ ok: true });
  }

  const segment = process.env.RESEND_SEGMENT_ID;
  const contact = await resend(
    "/contacts",
    {
      email,
      first_name: name,
      unsubscribed: false,
      ...(segment ? { segments: [{ id: segment }] } : {}),
    },
    key,
  ).catch(() => null);

  // An existing contact is a success too: same message either way, so the form
  // can't be used to find out who is on the list.
  const exists = contact && [409, 422].includes(contact.status);
  if (!contact || (!contact.ok && !exists)) {
    console.error("[waitlist] contact create failed", contact?.status, await contact?.text().catch(() => ""));
    return json({ error: "Couldn't save your details. Please try again." }, 502);
  }

  console.info(`[waitlist] contact ${contact.ok ? "created" : "already existed"}`);
  const from = process.env.RESEND_FROM;
  const replyTo = process.env.RESEND_REPLY_TO;
  if (from && contact.ok) {
    // Best effort: the signup is already saved, a failed email must not fail it.
    const sent = await resend(
      "/emails",
      {
        from,
        to: email,
        subject: "You're on the list",
        ...(replyTo ? { reply_to: replyTo } : {}),
        html: confirmationHtml(name.split(/\s+/)[0]),
      },
      key,
    ).catch(() => null);
    if (!sent?.ok) console.error("[waitlist] confirmation email failed", sent?.status);
    else console.info("[waitlist] confirmation email sent");
  } else if (!from) {
    console.warn("[waitlist] RESEND_FROM is empty: no confirmation email");
  } else {
    console.info("[waitlist] existing contact: no confirmation email sent");
  }

  return json({ ok: true });
}
