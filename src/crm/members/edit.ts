/** Staff correct a member's details. The audit row names the fields changed, never their values. */
import type { Db } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";
import { hasRole } from "../admin/guard";
import { normalizeEmail } from "./index";

export type MemberEdit = {
  name?: string;
  email?: string;
  /** Already normalised to E.164. */
  phoneE164?: string;
  birthday?: { month: number; day: number } | null;
};

export type EditResult = "done" | "not_found" | "forbidden" | "email_taken" | "phone_taken";

export async function editMember(db: Db, admin: AdminIdentity, memberId: string, input: MemberEdit): Promise<EditResult> {
  try {
    return await db.begin(async (tx) => {
      const [member] = await tx`
        select name, email, phone_e164, birth_month, birth_day from members
        where org_id = ${admin.orgId} and id = ${memberId} and status <> 'deleted' for update`;
      if (!member) return "not_found" as const;

      const name = input.name ?? member.name;
      const email = input.email === undefined ? member.email : normalizeEmail(input.email);
      const phone = input.phoneE164 ?? member.phone_e164;
      const month = input.birthday === undefined ? member.birth_month : (input.birthday?.month ?? null);
      const day = input.birthday === undefined ? member.birth_day : (input.birthday?.day ?? null);
      const fields = [
        name !== member.name && "name",
        email !== normalizeEmail(member.email) && "email",
        phone !== member.phone_e164 && "phone",
        (month !== member.birth_month || day !== member.birth_day) && "birthday",
      ].filter(Boolean) as string[];
      if (fields.length === 0) return "done" as const;
      // Either of these hands the account to whoever holds the new address or number.
      if ((fields.includes("email") || fields.includes("phone")) && !hasRole(admin, "owner")) return "forbidden" as const;

      await tx`
        update members set name = ${name}, email = ${email}, phone_e164 = ${phone}, birth_month = ${month}, birth_day = ${day}
        where org_id = ${admin.orgId} and id = ${memberId}`;
      if (fields.includes("phone")) {
        // A new number is unproven, and may belong to a different Runchise customer.
        await tx`
          update members set phone_verified_at = null, runchise_customer_id = null, sales_checked_at = null,
                             sales_synced_at = null, runchise_synced_hash = null
          where org_id = ${admin.orgId} and id = ${memberId}`;
      }
      if (fields.includes("email")) {
        await tx`delete from sessions where subject_type = 'member' and subject_id = ${memberId}`;
        await tx`delete from login_codes where org_id = ${admin.orgId} and email = ${member.email} and purpose <> 'admin'`;
      }
      await writeAudit(tx, admin, { action: "member.edit", targetType: "member", targetId: memberId, after: { fields } });
      return "done" as const;
    });
  } catch (err) {
    const constraint = (err as { constraint_name?: string }).constraint_name;
    if (constraint === "members_email_key") return "email_taken";
    if (constraint === "members_phone_key") return "phone_taken";
    throw err;
  }
}
