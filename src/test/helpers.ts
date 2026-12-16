import { randomInt, randomUUID } from "node:crypto";
import { createDb, type Db } from "@/db/client";
import { TEST_APP_URL, TEST_OWNER_URL } from "./env";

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
