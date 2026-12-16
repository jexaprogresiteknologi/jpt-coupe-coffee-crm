import type { Queryable } from "@/db/client";

export { normalizePhone } from "./phone";

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export type MemberRef = { id: string; orgId: string; status: "active" | "blocked" | "deleted" };

/** The active member with this email, or null. Blocked and deleted members cannot sign in. */
export async function findActiveMemberByEmail(db: Queryable, orgId: string, email: string): Promise<MemberRef | null> {
  const [row] = await db`
    select id, org_id, status from members
    where org_id = ${orgId} and email = ${normalizeEmail(email)} and status = 'active'`;
  return row ? { id: row.id, orgId: row.org_id, status: row.status } : null;
}
