/** POST { code }: the member deletes their own account. */
import { z } from "zod";
import { checkLoginCode } from "@/crm/auth/codes";
import { withinVerifyLimits } from "@/crm/auth/member-login";
import { SESSION_POLICY } from "@/crm/auth/sessions";
import { deleteOwnAccount } from "@/crm/members/delete";
import { getProfile } from "@/crm/members/profile";
import { db } from "@/db/client";
import { clearedCookie, clientIp, json } from "@/lib/http";
import { memberRoute } from "@/lib/member-api";

const Body = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
const WRONG = "That code didn't work. Request a new one and try again.";

export async function POST(request: Request) {
  return memberRoute(request, async (member, raw) => {
    const body = Body.safeParse(raw);
    if (!body.success) return json({ error: WRONG }, 400);
    const sql = db();
    const who = { orgId: member.orgId, memberId: member.id };
    const { email } = await getProfile(sql, who);
    if (!(await withinVerifyLimits(sql, member.orgId, clientIp(request), email))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }
    if (!(await checkLoginCode(sql, { orgId: member.orgId, email, purpose: "member", code: body.data.code }))) {
      return json({ error: WRONG }, 400);
    }
    await deleteOwnAccount(sql, who);
    return json({ ok: true }, 200, { "Set-Cookie": clearedCookie(SESSION_POLICY.member.cookie) });
  });
}
