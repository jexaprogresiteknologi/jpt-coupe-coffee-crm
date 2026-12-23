/**
 * Confirming that a phone number is the member's (bug: anyone could join with someone else's). The
 * member sends the cafe a WhatsApp message carrying a short code; staff see that it came from the
 * registered number and confirm. A later automatic WhatsApp code would set the same column.
 */
import type { Db } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";
import { hmac } from "../auth/secret";

/** No 0/O or 1/I/L, so it can be read aloud and typed. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** The same for the same member and number, so nothing needs storing; it changes with the number. */
export function phoneCheckCode(memberId: string, phoneE164: string): string {
  const bytes = Buffer.from(hmac("phone-check", memberId, phoneE164), "hex");
  return Array.from(bytes.subarray(0, 5), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function confirmPhone(db: Db, admin: AdminIdentity, memberId: string): Promise<"done" | "already_done" | "not_found"> {
  return db.begin(async (tx) => {
    const [member] = await tx`
      select phone_verified_at from members
      where org_id = ${admin.orgId} and id = ${memberId} and status = 'active' for update`;
    if (!member) return "not_found" as const;
    if (member.phone_verified_at) return "already_done" as const;
    await tx`update members set phone_verified_at = now() where org_id = ${admin.orgId} and id = ${memberId}`;
    await writeAudit(tx, admin, { action: "member.confirm_phone", targetType: "member", targetId: memberId });
    return "done" as const;
  });
}
