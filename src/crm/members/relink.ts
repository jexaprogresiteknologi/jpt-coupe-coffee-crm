/** An owner sets or clears which Runchise customer a member is. */
import type { Db } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";

/** `null` clears the link, and the link job tries again. */
export async function relinkMember(
  db: Db,
  admin: AdminIdentity,
  memberId: string,
  customerId: number | null,
): Promise<"done" | "not_found" | "taken"> {
  return db.begin(async (tx) => {
    const [member] = await tx`
      select runchise_customer_id::text as customer from members
      where org_id = ${admin.orgId} and id = ${memberId} and status <> 'deleted' for update`;
    if (!member) return "not_found" as const;
    if (customerId !== null) {
      const [other] = await tx`
        select 1 from members
        where org_id = ${admin.orgId} and runchise_customer_id = ${customerId} and id <> ${memberId}`;
      if (other) return "taken" as const;
    }
    await tx`
      update members set runchise_customer_id = ${customerId}, sales_checked_at = null, sales_synced_at = null, runchise_synced_hash = null
      where org_id = ${admin.orgId} and id = ${memberId}`;
    await tx`
      update sync_problems set resolved_at = now(), resolved_by = ${admin.id}, note = 'Link changed'
      where org_id = ${admin.orgId} and ref = ${memberId} and resolved_at is null
        and kind in ('duplicate_runchise_customer', 'runchise_customer_taken')`;
    await writeAudit(tx, admin, {
      action: "member.relink",
      targetType: "member",
      targetId: memberId,
      before: { customerId: member.customer === null ? null : Number(member.customer) },
      after: { customerId },
    });
    return "done" as const;
  });
}
