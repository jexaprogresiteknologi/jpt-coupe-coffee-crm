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
  // Made-up purchases that spread the members over the four levels, each worth one stamp.
  // [rupiah in total, visits, days since the latest visit]
  const history = [
    [45_000, 1, 2],
    [150_000, 2, 5],
    [420_000, 5, 1], // close to Silver
    [650_000, 7, 3],
    [1_300_000, 8, 4], // close to Gold
    [1_800_000, 6, 1],
    [3_600_000, 9, 2],
    [700_000, 4, 90], // has not been back
  ];
  const members = await sql`select id from members where org_id = ${org.id} order by member_no limit ${history.length}`;
  for (const [i, m] of members.entries()) {
    const [total, visits, latest] = history[i];
    // A stand-in customer id, so the demo member counts as linked.
    await sql`update members set runchise_customer_id = ${900_000 + i} where id = ${m.id} and runchise_customer_id is null`;
    for (let v = 0; v < visits; v++) {
      const saleId = `seed-${i + 1}-${v + 1}`;
      const each = Math.floor(total / visits);
      const amount = v === 0 ? total - each * (visits - 1) : each;
      const at = new Date(Date.now() - (latest + v * 9) * 86_400_000);
      await sql`
        insert into runchise_sales (org_id, runchise_sale_id, status, runchise_customer_id, member_id, sales_time,
                                    total_sales, stamps_earned)
        values (${org.id}, ${saleId}, 'ok', ${900_000 + i}, ${m.id}, ${at}, ${amount}, 1)
        on conflict (org_id, runchise_sale_id) do nothing`;
      await earn(sql, { orgId: org.id, memberId: m.id, saleRef: saleId, stamps: 1 });
    }
  }
  // The demo members with purchases have confirmed numbers; the others show the confirmation step.
  await sql`update members set phone_verified_at = now()
            where org_id = ${org.id} and phone_verified_at is null and runchise_customer_id is not null`;
  await sql`
    insert into rewards (org_id, name, stamp_cost)
    select ${org.id}, 'Placeholder: free drink', 5
    where not exists (select 1 from rewards where org_id = ${org.id})`;
  console.info("[seed] done");
}

main()
  .catch((err) => {
    console.error("[seed] failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
