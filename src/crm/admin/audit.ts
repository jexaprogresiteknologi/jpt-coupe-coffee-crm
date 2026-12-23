/**
 * The audit trail. Every admin write goes through `performAdminAction`, which runs the write and its
 * audit row in one transaction: no audit row without the change, no change without an audit row.
 * The audit_log table is append-only for the app role (see migration 0001).
 */
import type { Db, Queryable } from "@/db/client";

export type Role = "owner" | "staff" | "cashier";
export type AdminIdentity = { id: string; orgId: string; name: string; role: Role };

export type AuditEntry = {
  action: string;
  targetType?: string;
  targetId?: string;
  before?: unknown;
  after?: unknown;
};

export async function writeAudit(db: Queryable, admin: Pick<AdminIdentity, "id" | "orgId">, entry: AuditEntry) {
  await db`
    insert into audit_log (org_id, admin_user_id, action, target_type, target_id, before, after)
    values (${admin.orgId}, ${admin.id}, ${entry.action}, ${entry.targetType ?? null}, ${entry.targetId ?? null},
            ${entry.before === undefined ? null : db.json(entry.before as never)},
            ${entry.after === undefined ? null : db.json(entry.after as never)})`;
}

/** Runs `write` and records `audit` in the same transaction. */
export async function performAdminAction<T>(
  db: Db,
  admin: AdminIdentity,
  audit: AuditEntry,
  write: (tx: Queryable) => Promise<T>,
): Promise<T> {
  return db.begin(async (tx) => {
    const result = await write(tx);
    await writeAudit(tx, admin, audit);
    return result;
  });
}
