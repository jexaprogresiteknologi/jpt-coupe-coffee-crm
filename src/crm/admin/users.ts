/** Admin accounts: add, change role, switch off. There is always at least one active owner. */
import type { Db, Queryable } from "@/db/client";
import { normalizeEmail } from "../members";
import { writeAudit, type AdminIdentity, type Role } from "./audit";

export async function addAdmin(
  db: Db,
  actor: AdminIdentity,
  input: { email: string; name: string; role: Role },
): Promise<"created" | "exists"> {
  return db.begin(async (tx) => {
    const [row] = await tx`
      insert into admin_users (org_id, email, name, role)
      values (${actor.orgId}, ${normalizeEmail(input.email)}, ${input.name}, ${input.role})
      on conflict (org_id, email) do nothing returning id`;
    if (!row) return "exists" as const;
    await writeAudit(tx, actor, { action: "admin.add", targetType: "admin_user", targetId: row.id, after: { role: input.role } });
    return "created" as const;
  });
}

async function activeOwners(tx: Queryable, orgId: string): Promise<string[]> {
  const rows = await tx`select id from admin_users where org_id = ${orgId} and role = 'owner' and active for update`;
  return rows.map((r) => r.id as string);
}

export async function updateAdmin(
  db: Db,
  actor: AdminIdentity,
  id: string,
  change: { role?: Role; active?: boolean },
): Promise<"done" | "not_found" | "last_owner"> {
  return db.begin(async (tx) => {
    const owners = await activeOwners(tx, actor.orgId);
    const [before] = await tx`select role, active from admin_users where org_id = ${actor.orgId} and id = ${id}`;
    if (!before) return "not_found" as const;
    const role = change.role ?? (before.role as Role);
    const active = change.active ?? (before.active as boolean);
    if (owners.length === 1 && owners[0] === id && (role !== "owner" || !active)) return "last_owner" as const;
    await tx`update admin_users set role = ${role}, active = ${active} where org_id = ${actor.orgId} and id = ${id}`;
    if (!active) await tx`delete from sessions where subject_type = 'admin' and subject_id = ${id}`;
    await writeAudit(tx, actor, {
      action: "admin.update",
      targetType: "admin_user",
      targetId: id,
      before: { role: before.role, active: before.active },
      after: { role, active },
    });
    return "done" as const;
  });
}
