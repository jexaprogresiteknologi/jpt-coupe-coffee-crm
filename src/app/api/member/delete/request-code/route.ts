/** POST: emails the signed-in member a code to confirm deleting their account. */
import { after } from "next/server";
import { CODE_MINUTES, issueLoginCode } from "@/crm/auth/codes";
import { withinRequestLimits } from "@/crm/auth/member-login";
import { sendSignInEmail } from "@/crm/messaging/sign-in";
import { deleteCodeEmail } from "@/crm/messaging/templates/delete-code";
import { getProfile } from "@/crm/members/profile";
import { db } from "@/db/client";
import { brand } from "@/lib/brand";
import { clientIp, json } from "@/lib/http";
import { memberRoute } from "@/lib/member-api";

export async function POST(request: Request) {
  return memberRoute(request, async (member) => {
    const sql = db();
    const { email } = await getProfile(sql, { orgId: member.orgId, memberId: member.id });
    if (!(await withinRequestLimits(sql, member.orgId, clientIp(request), email))) {
      return json({ error: "Too many tries. Please wait a few minutes." }, 429);
    }
    const code = await issueLoginCode(sql, { orgId: member.orgId, email, purpose: "member" });
    after(async () => {
      await sendSignInEmail(sql, member.orgId, { to: email, ...deleteCodeEmail({ code, minutes: CODE_MINUTES, brand }) });
    });
    return json({ ok: true });
  });
}
