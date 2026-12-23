/** Everything held about one member, for a member who asks for it (docs/crm/07-privacy.md). */
import type { Db } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";

export async function exportMember(db: Db, admin: AdminIdentity, memberId: string): Promise<Record<string, unknown> | null> {
  const org = admin.orgId;
  return db.begin(async (tx) => {
    const [profile] = await tx`
      select member_no, name, email, phone_e164 as phone, phone_verified_at, birth_month, birth_day,
             marketing_email_ok, marketing_wa_ok, consent_version, status, created_at, runchise_customer_id
      from members where org_id = ${org} and id = ${memberId} and status <> 'deleted'`;
    if (!profile) return null;
    const data = {
      profile,
      consents: await tx`
        select kind, granted, version, source, created_at from consent_events
        where org_id = ${org} and member_id = ${memberId} order by created_at`,
      purchases: await tx`
        select sales_time, total_sales, total_refund, status, receipt_no, stamps_earned,
               raw -> 'sale_detail_transactions' as items
        from runchise_sales where org_id = ${org} and member_id = ${memberId} order by sales_time`,
      stamps: await tx`
        select kind, delta, created_at from stamp_ledger
        where org_id = ${org} and member_id = ${memberId} order by created_at`,
      rewardCodes: await tx`
        select r.name as reward, c.code, c.stamp_cost, c.status, c.created_at, c.closed_at
        from reward_codes c join rewards r on r.id = c.reward_id
        where c.org_id = ${org} and c.member_id = ${memberId} order by c.created_at`,
      benefits: await tx`
        select benefit_text, tier, created_at from benefit_uses
        where org_id = ${org} and member_id = ${memberId} order by created_at`,
      messages: await tx`
        select channel, template, status, sent_at, created_at from messages
        where org_id = ${org} and member_id = ${memberId} order by created_at`,
    };
    await writeAudit(tx, admin, { action: "member.export", targetType: "member", targetId: memberId });
    return data;
  });
}
