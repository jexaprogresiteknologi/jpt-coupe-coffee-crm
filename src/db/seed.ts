/**
 * Development seed: one organisation and a few fake members. Refuses to run in production.
 * Run with `npm run db:seed` after `npm run db:migrate`. Safe to run twice.
 * All data is fake: example.test addresses and +62 800 numbers.
 */
import { earn } from "@/crm/ledger";
import { closeDb, db } from "./client";

const DEV_ORG_SLUG = "dev";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production");
  const sql = db();

  await sql`insert into orgs (slug, name) values (${DEV_ORG_SLUG}, 'Dev organisation') on conflict (slug) do nothing`;
  const [org] = await sql`select id from orgs where slug = ${DEV_ORG_SLUG}`;
  await sql`insert into settings (org_id) values (${org.id}) on conflict do nothing`;

  for (let i = 1; i <= 12; i++) {
    await sql`
      insert into members (org_id, name, email, phone_e164, birth_month, birth_day, consent_version)
      values (${org.id}, ${`Fake Member ${i}`}, ${`member${i}@example.test`},
              ${`+62800000${String(i).padStart(4, "0")}`}, ${(i % 12) + 1}, ${(i % 28) + 1}, 'dev')
      on conflict do nothing`;
  }
  // A few stamps for the first members, through the ledger (never by direct insert).
  const members = await sql`select id from members where org_id = ${org.id} order by member_no limit 6`;
  for (const [i, m] of members.entries()) {
    await earn(sql, { orgId: org.id, memberId: m.id, saleRef: `seed-sale-${i + 1}`, stamps: i + 1 });
  }
  console.info("[seed] done");
}

main()
  .catch((err) => {
    console.error("[seed] failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
