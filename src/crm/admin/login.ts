/** Admin sign-in by email code. Same shape as member sign-in, but only for addresses in admin_users. */
import type { Db } from "@/db/client";
import { checkLoginCode, issueLoginCode } from "../auth/codes";
import { createSession } from "../auth/sessions";
import { normalizeEmail } from "../members";
import { writeAudit } from "./audit";

async function findActiveAdmin(db: Db, orgId: string, email: string) {
  const [row] = await db`
    select id, name, role from admin_users
    where org_id = ${orgId} and email = ${normalizeEmail(email)} and active`;
  return row ? { id: row.id as string, name: row.name as string, role: row.role as "owner" | "staff" | "cashier" } : null;
}

/** A code for an active admin, or null (and nothing written) for any other address. */
export async function requestAdminCode(db: Db, input: { orgId: string; email: string }): Promise<string | null> {
  if (!(await findActiveAdmin(db, input.orgId, input.email))) return null;
  return issueLoginCode(db, { orgId: input.orgId, email: input.email, purpose: "admin" });
}

export async function verifyAdminCode(
  db: Db,
  input: { orgId: string; email: string; code: string; userAgent?: string | null },
): Promise<{ adminId: string; token: string; maxAgeSeconds: number } | null> {
  if (!(await checkLoginCode(db, { orgId: input.orgId, email: input.email, purpose: "admin", code: input.code }))) {
    return null;
  }
  const admin = await findActiveAdmin(db, input.orgId, input.email);
  if (!admin) return null;
  const session = await createSession(db, {
    orgId: input.orgId,
    subjectType: "admin",
    subjectId: admin.id,
    userAgent: input.userAgent,
  });
  await writeAudit(db, { id: admin.id, orgId: input.orgId }, { action: "admin.sign_in" });
  return { adminId: admin.id, ...session };
}
