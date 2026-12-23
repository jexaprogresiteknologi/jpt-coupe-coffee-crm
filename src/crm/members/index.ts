import type { Db, Queryable } from "@/db/client";
import { findSession } from "../auth/sessions";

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

export type MemberIdentity = { id: string; orgId: string; name: string; memberNo: number; linked: boolean; confirmed: boolean };

/** The signed-in member for a session token, or null. Blocked and deleted members have no session. */
export async function authenticateMember(db: Db, token: string | undefined | null): Promise<MemberIdentity | null> {
  const session = await findSession(db, token);
  if (!session || session.subjectType !== "member") return null;
  const [row] = await db`
    select id, org_id, name, member_no, runchise_customer_id is not null as linked,
           phone_verified_at is not null as confirmed from members
    where id = ${session.subjectId} and org_id = ${session.orgId} and status = 'active'`;
  return row ? { id: row.id, orgId: row.org_id, name: row.name, memberNo: row.member_no, linked: row.linked, confirmed: row.confirmed } : null;
}
