import type { Db } from "@/db/client";
import { findSession } from "../auth/sessions";
import type { AdminIdentity, Role } from "./audit";

/**
 * The signed-in admin for a session token, or null. A member session never qualifies (the session's
 * subject type must be `admin`), and a deactivated admin loses access at once.
 */
export async function authenticateAdmin(db: Db, token: string | undefined | null): Promise<AdminIdentity | null> {
  const session = await findSession(db, token);
  if (!session || session.subjectType !== "admin") return null;
  const [row] = await db`
    select id, org_id, name, role from admin_users
    where id = ${session.subjectId} and org_id = ${session.orgId} and active`;
  return row ? { id: row.id, orgId: row.org_id, name: row.name, role: row.role } : null;
}

const RANK: Record<Role, number> = { cashier: 1, staff: 2, owner: 3 };

/** Each role can do everything the ones below it can: owner, staff, cashier (counter page only). */
export function hasRole(admin: Pick<AdminIdentity, "role">, required: Role): boolean {
  return RANK[admin.role] >= RANK[required];
}
