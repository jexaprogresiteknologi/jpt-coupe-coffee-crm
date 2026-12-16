/**
 * Setup: create (or restore) the first owner. Used by the `create-owner` command, which is the only
 * way to get into an empty admin area. The organisation is created here if none exists yet.
 */
import type { Db } from "@/db/client";
import { normalizeEmail } from "../members";
import { performAdminAction } from "./audit";

export type OwnerInput = { email: string; name: string; org?: { slug: string; name: string } };

export async function createOwner(db: Db, input: OwnerInput): Promise<{ adminId: string; orgId: string; created: boolean }> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("That email address is not valid");
  const name = input.name.trim();
  if (!name || name.length > 80) throw new Error("Name is required (80 characters at most)");

  let [org] = await db`select id from orgs order by created_at, id limit 1`;
  if (!org) {
    if (!input.org) throw new Error("No organisation exists yet: pass --org-slug and --org-name");
    [org] = await db`insert into orgs (slug, name) values (${input.org.slug}, ${input.org.name}) returning id`;
    await db`insert into settings (org_id) values (${org.id}) on conflict do nothing`;
  }
  const orgId = org.id as string;

  const [existing] = await db`select id, role, active from admin_users where org_id = ${orgId} and email = ${email}`;
  const adminId = (existing?.id as string | undefined) ?? (await db`
    insert into admin_users (org_id, email, name, role) values (${orgId}, ${email}, ${name}, 'owner') returning id`)[0].id as string;

  // The new owner is the actor of their own creation: there is nobody else yet.
  await performAdminAction(
    db,
    { id: adminId, orgId, name, role: "owner" },
    {
      action: existing ? "admin.owner_restored" : "admin.owner_created",
      targetType: "admin_user",
      targetId: adminId,
      before: existing ? { role: existing.role, active: existing.active } : undefined,
      after: { role: "owner", active: true },
    },
    async (tx) => {
      if (existing) await tx`update admin_users set role = 'owner', active = true, name = ${name} where id = ${adminId}`;
    },
  );
  return { adminId, orgId, created: !existing };
}
