import { randomInt, randomUUID } from "node:crypto";
import { createDb, type Db } from "@/db/client";
import path from "node:path";
import { migrate } from "@/db/migrate";
import { TEST_ADMIN_URL, TEST_APP_PASSWORD, TEST_APP_URL, TEST_OWNER_URL } from "./env";

/** Connection as the restricted app role: what the web and worker use. */
export const appDb = (): Db => createDb(TEST_APP_URL, { max: 5 });
/** Connection as the database owner: only for checks that need to bypass the app role. */
export const ownerDb = (): Db => createDb(TEST_OWNER_URL, { max: 2 });

/** Each test makes its own organisation, because ledger rows can never be deleted. */
export async function createOrg(sql: Db): Promise<string> {
  const slug = `t-${randomUUID().slice(0, 8)}`;
  const [org] = await sql`insert into orgs (slug, name) values (${slug}, ${"Test org"}) returning id`;
  await sql`insert into settings (org_id) values (${org.id})`;
  return org.id as string;
}

let counter = 0;

export async function createMember(
  sql: Db,
  orgId: string,
  overrides: { email?: string; phone?: string; name?: string } = {},
): Promise<string> {
  const n = ++counter;
  const [m] = await sql`
    insert into members (org_id, name, email, phone_e164)
    values (${orgId}, ${overrides.name ?? `Member ${n}`},
            ${overrides.email ?? `m${n}-${randomUUID().slice(0, 6)}@example.test`},
            ${overrides.phone ?? `+628${String(randomInt(0, 1_000_000_000)).padStart(9, "0")}`})
    returning id`;
  return m.id as string;
}

/**
 * A brand-new migrated database with no organisation in it, for tests of "first run" behaviour.
 * Call `drop()` when done.
 */
export async function isolatedDb(): Promise<{ db: Db; drop: () => Promise<void> }> {
  const name = `crm_iso_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const admin = createDb(TEST_ADMIN_URL, { max: 1 });
  await admin.unsafe(`create database ${name}`);
  const owner = createDb(TEST_OWNER_URL.replace(/\/[^/]+$/, `/${name}`), { max: 2 });
  await migrate(owner, { dir: path.resolve(__dirname, "../db/migrations"), appPassword: TEST_APP_PASSWORD });
  await owner.end({ timeout: 5 });
  const db = createDb(TEST_APP_URL.replace(/\/[^/]+$/, `/${name}`), { max: 3 });
  return {
    db,
    drop: async () => {
      await db.end({ timeout: 5 });
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end({ timeout: 5 });
    },
  };
}

export async function createAdmin(
  sql: Db,
  orgId: string,
  overrides: { email?: string; role?: "owner" | "staff" | "cashier"; name?: string; active?: boolean } = {},
) {
  const email = overrides.email ?? `admin-${randomUUID().slice(0, 8)}@example.test`;
  const [row] = await sql`
    insert into admin_users (org_id, email, name, role, active)
    values (${orgId}, ${email}, ${overrides.name ?? "Test Admin"}, ${overrides.role ?? "staff"}, ${overrides.active ?? true})
    returning id`;
  return { id: row.id as string, email };
}
