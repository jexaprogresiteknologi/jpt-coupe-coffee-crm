/**
 * POST /api/auth/register  { email, code, name, phone, birthMonth?, birthDay?, acceptTerms,
 *                            marketingEmail?, marketingWhatsapp?, trap? }
 * Creates the member once the emailed code checks out, and signs them in. When Runchise is switched
 * on, the member is linked to a POS customer after the response; until then the card says so.
 */
import { after } from "next/server";
import { z } from "zod";
import { withinVerifyLimits } from "@/crm/auth/member-login";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { errorText, log } from "@/crm/log";
import { linkMember } from "@/crm/members/link";
import { normalizeEmail, normalizePhone } from "@/crm/members";
import { registerMember } from "@/crm/members/register";
import { getOrgId } from "@/crm/org";
import { connectRunchise, runchiseEnabled } from "@/crm/runchise";
import { db } from "@/db/client";
import { CONSENT_VERSION } from "@/lib/consent";
import { clientIp, json, sameOrigin, sessionCookie } from "@/lib/http";

const month = z.coerce.number().int().min(1).max(12);
const day = z.coerce.number().int().min(1).max(31);

const Body = z
  .object({
    email: z.string().trim().max(254).pipe(z.email()),
    code: z.string().trim().regex(/^\d{6}$/),
    name: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(30),
    birthMonth: month.nullish(),
    birthDay: day.nullish(),
    acceptTerms: z.literal(true),
    marketingEmail: z.boolean().default(false),
    marketingWhatsapp: z.boolean().default(false),
    trap: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if ((v.birthMonth == null) !== (v.birthDay == null)) {
      ctx.addIssue({ code: "custom", path: ["birthDay"], message: "Add both the day and the month, or neither." });
    } else if (v.birthMonth != null && v.birthDay != null) {
      // 2000 was a leap year, so 29 February is allowed; the year itself is never stored.
      const last = new Date(Date.UTC(2000, v.birthMonth, 0)).getUTCDate();
      if (v.birthDay > last) ctx.addIssue({ code: "custom", path: ["birthDay"], message: "That date doesn't exist." });
    }
  });

const MESSAGES: Record<string, string> = {
  email: "That email doesn't look right.",
  code: "That code didn't work. Request a new one and try again.",
  name: "Please enter your name (up to 80 characters).",
  acceptTerms: "Please agree to the program terms and privacy notice to join.",
};

/** Best effort, after the response. The `link-members` job picks up whatever fails here. */
async function linkNewMember(orgId: string, memberId: string) {
  try {
    const runchise = await connectRunchise(db(), orgId);
    if (runchise) await linkMember(db(), runchise, { orgId, memberId });
  } catch (err) {
    log.warn("member link failed", { member: memberId, error: errorText(err) });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue?.path[0] ?? "form");
    return json({ error: issue?.message && issue.code === "custom" ? issue.message : (MESSAGES[field] ?? "Please check the form."), field }, 400);
  }
  const data = parsed.data;
  if (data.trap) {
    log.warn("registration dropped: honeypot field was filled");
    return json({ error: MESSAGES.code, field: "code" }, 400);
  }
  const phone = normalizePhone(data.phone);
  if (!phone) return json({ error: "Please enter a valid Indonesian mobile number, like 0812 3456 7890.", field: "phone" }, 400);
  const email = normalizeEmail(data.email);

  try {
    const sql = db();
    const orgId = await getOrgId(sql);
    if (!orgId) return json({ error: "Sign-up is unavailable right now." }, 503);

    if (!(await withinVerifyLimits(sql, orgId, clientIp(request), email, "register"))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }

    const result = await registerMember(sql, {
      orgId,
      email,
      code: data.code,
      name: data.name,
      phoneE164: phone,
      birthMonth: data.birthMonth,
      birthDay: data.birthDay,
      marketingEmailOk: data.marketingEmail,
      marketingWaOk: data.marketingWhatsapp,
      consentVersion: CONSENT_VERSION,
      userAgent: request.headers.get("user-agent"),
    });

    switch (result.status) {
      case "created":
        if (runchiseEnabled()) after(() => linkNewMember(orgId, result.memberId));
        return json({ ok: true }, 200, {
          "Set-Cookie": sessionCookie(SESSION_POLICY.member.cookie, result.token, result.maxAgeSeconds),
        });
      case "email_taken":
        return json({ error: "This email already has a membership. Please sign in instead.", field: "email", reason: "email_taken" }, 409);
      case "phone_taken":
        return json(
          { error: "That number is already used by another membership. Check the number, or sign in if it's yours.", field: "phone", reason: "phone_taken" },
          409,
        );
      default:
        return json({ error: MESSAGES.code, field: "code" }, 400);
    }
  } catch (err) {
    log.error("register failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
