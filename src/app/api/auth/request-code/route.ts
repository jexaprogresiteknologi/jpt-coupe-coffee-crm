/**
 * POST /api/auth/request-code  { email }
 * Sends a sign-in code to an active member. The answer is the same whether or not the email belongs
 * to a member, and the email is sent after the response, so neither the body nor the timing tells.
 */
import { after } from "next/server";
import { z } from "zod";
import { requestMemberCode, withinRequestLimits } from "@/crm/auth/member-login";
import { CODE_MINUTES } from "@/crm/auth/codes";
import { errorText, log } from "@/crm/log";
import { sendSignInEmail } from "@/crm/messaging/sign-in";
import { loginCodeEmail } from "@/crm/messaging/templates/login-code";
import { normalizeEmail } from "@/crm/members";
import { getOrgId } from "@/crm/org";
import { db } from "@/db/client";
import { brand } from "@/lib/brand";
import { clientIp, json, sameOrigin } from "@/lib/http";

const Body = z.object({ email: z.string().trim().max(254).pipe(z.email()) });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Forbidden" }, 403);

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: "That email doesn't look right." }, 400);
  const email = normalizeEmail(body.data.email);

  try {
    const sql = db();
    const orgId = await getOrgId(sql);
    if (!orgId) return json({ error: "Sign-in is unavailable right now." }, 503);

    if (!(await withinRequestLimits(sql, orgId, clientIp(request), email))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }

    const code = await requestMemberCode(sql, { orgId, email });
    if (code) {
      after(async () => {
        const { subject, html } = loginCodeEmail({ code, minutes: CODE_MINUTES, brand });
        await sendSignInEmail(db(), orgId, { to: email, subject, html });
      });
    }
    return json({ ok: true });
  } catch (err) {
    log.error("request-code failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
