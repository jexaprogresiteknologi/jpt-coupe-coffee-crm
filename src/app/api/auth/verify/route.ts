/**
 * POST /api/auth/verify  { email, code }
 * Opens a member session. One generic failure for every reason (wrong, expired, used, not a member).
 */
import { z } from "zod";
import { verifyMemberCode, withinVerifyLimits } from "@/crm/auth/member-login";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { normalizeEmail } from "@/crm/members";
import { getOrgId } from "@/crm/org";
import { db } from "@/db/client";
import { clientIp, json, sameOrigin, sessionCookie } from "@/lib/http";

const Body = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  code: z.string().trim().regex(/^\d{6}$/),
});

const FAILED = "That code didn't work. Request a new one and try again.";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: FAILED }, 400);
  const email = normalizeEmail(body.data.email);

  try {
    const sql = db();
    const orgId = await getOrgId(sql);
    if (!orgId) return json({ error: "Sign-in is unavailable right now." }, 503);

    if (!(await withinVerifyLimits(sql, orgId, clientIp(request), email))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }

    const session = await verifyMemberCode(sql, {
      orgId,
      email,
      code: body.data.code,
      userAgent: request.headers.get("user-agent"),
    });
    if (!session) return json({ error: FAILED }, 400);

    return json({ ok: true }, 200, {
      "Set-Cookie": sessionCookie(SESSION_POLICY.member.cookie, session.token, session.maxAgeSeconds),
    });
  } catch (err) {
    log.error("verify failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
