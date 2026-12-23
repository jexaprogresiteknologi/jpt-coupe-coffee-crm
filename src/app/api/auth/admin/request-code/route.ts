/**
 * POST /api/auth/admin/request-code  { email }
 * Sends a sign-in code to an active admin user. Same answer and timing for any other address.
 */
import { after } from "next/server";
import { z } from "zod";
import { requestAdminCode } from "@/crm/admin/login";
import { CODE_MINUTES } from "@/crm/auth/codes";
import { withinRequestLimits } from "@/crm/auth/member-login";
import { errorText, log } from "@/crm/log";
import { normalizeEmail } from "@/crm/members";
import { sendSignInEmail } from "@/crm/messaging/sign-in";
import { loginCodeEmail } from "@/crm/messaging/templates/login-code";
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

    if (!(await withinRequestLimits(sql, orgId, clientIp(request), email, "admin"))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }

    const code = await requestAdminCode(sql, { orgId, email });
    if (code) {
      after(async () => {
        const { subject, html } = loginCodeEmail({ code, minutes: CODE_MINUTES, brand });
        await sendSignInEmail(db(), orgId, { to: email, subject, html });
      });
    }
    return json({ ok: true });
  } catch (err) {
    log.error("admin request-code failed", { error: errorText(err) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
