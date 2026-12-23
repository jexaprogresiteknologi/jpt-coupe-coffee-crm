/** The link in a marketing email that withdraws the consent for it. */
import type { Db } from "@/db/client";
import { hmac, safeEqual } from "../auth/secret";

export const unsubscribeToken = (memberId: string) => hmac("unsubscribe", memberId);

export async function unsubscribeEmail(db: Db, memberId: string, token: string): Promise<boolean> {
  if (!safeEqual(token, unsubscribeToken(memberId))) return false;
  await db.begin(async (tx) => {
    const [member] = await tx`
      update members set marketing_email_ok = false
      where id = ${memberId} and status <> 'deleted' and marketing_email_ok
      returning org_id, consent_version`;
    if (!member) return;
    await tx`
      insert into consent_events (org_id, member_id, kind, granted, version, source)
      values (${member.org_id}, ${memberId}, 'marketing_email', false, ${member.consent_version}, 'profile')`;
  });
  return true;
}
