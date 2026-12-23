/**
 * Removes a member's personal data and keeps the anonymous rows, so totals still add up
 * (docs/crm/07-privacy.md). The audit row names no personal data: that table can never be edited.
 */
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";
import { release } from "../ledger";

/**
 * Ends the member's live code. A counter code releases at once. A promo code may still work at the
 * POS, so it is only marked: the worker deactivates it before releasing.
 */
async function dropCodes(tx: Queryable, orgId: string, memberId: string) {
  const codes = await tx`
    update reward_codes set cancel_requested_at = now()
    where org_id = ${orgId} and member_id = ${memberId} and status in ('issuing', 'open', 'expiring')
    returning id, method`;
  for (const code of codes) {
    if (code.method !== "counter") continue;
    await release(tx, { orgId, memberId, codeId: code.id });
    await tx`update reward_codes set status = 'cancelled', closed_at = now() where id = ${code.id}`;
  }
}

async function erase(tx: Queryable, orgId: string, memberId: string): Promise<boolean> {
  const [member] = await tx`
    select email from members where org_id = ${orgId} and id = ${memberId} and status <> 'deleted' for update`;
  if (!member) return false;
  await dropCodes(tx, orgId, memberId);
  await tx`delete from sessions where subject_type = 'member' and subject_id = ${memberId}`;
  await tx`delete from login_codes where org_id = ${orgId} and email = ${member.email} and purpose <> 'admin'`;
  await tx`delete from messages where org_id = ${orgId} and member_id = ${memberId}`;
  await tx`delete from member_levels where org_id = ${orgId} and member_id = ${memberId}`;
  await tx`
    update members set status = 'deleted', deleted_at = now(), name = null, email = null, phone_e164 = null,
      birth_month = null, birth_day = null, phone_verified_at = null, runchise_customer_id = null,
      runchise_synced_hash = null,
      marketing_email_ok = false, marketing_wa_ok = false
    where org_id = ${orgId} and id = ${memberId}`;
  return true;
}

/** An owner removes a member: on request, or to free a number that someone else signed up with. */
export async function deleteMember(
  db: Db,
  admin: AdminIdentity,
  memberId: string,
  reason: "request" | "wrong_number",
): Promise<boolean> {
  return db.begin(async (tx) => {
    if (reason === "wrong_number") {
      // A confirmed number is the member's own: this is only for accounts that never proved it.
      const [confirmed] = await tx`
        select 1 from members where org_id = ${admin.orgId} and id = ${memberId} and phone_verified_at is not null`;
      if (confirmed) return false;
    }
    if (!(await erase(tx, admin.orgId, memberId))) return false;
    await writeAudit(tx, admin, { action: "member.delete", targetType: "member", targetId: memberId, after: { reason } });
    return true;
  });
}

/** A member removes their own account. */
export async function deleteOwnAccount(db: Db, who: { orgId: string; memberId: string }): Promise<boolean> {
  return db.begin((tx) => erase(tx, who.orgId, who.memberId));
}
