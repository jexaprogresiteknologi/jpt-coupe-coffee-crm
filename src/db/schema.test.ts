import { afterAll, describe, expect, it } from "vitest";
import { APP_ROLE } from "./migrate";
import { appDb, createMember, createOrg, ownerDb } from "@/test/helpers";

const app = appDb();
const owner = ownerDb();
afterAll(async () => {
  await app.end({ timeout: 5 });
  await owner.end({ timeout: 5 });
});

async function sqlState(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (err) {
    return (err as { code?: string }).code;
  }
  return undefined;
}

describe("schema", () => {
  it("has org_id on every table except orgs and schema_migrations", async () => {
    const rows = await owner`
      select t.table_name from information_schema.tables t
      where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
        and t.table_name not in ('orgs', 'schema_migrations')
        and not exists (select 1 from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = t.table_name and c.column_name = 'org_id')`;
    expect(rows.map((r) => r.table_name)).toEqual([]);
  });

  it("assigns member numbers per organisation, starting at 1", async () => {
    const a = await createOrg(app);
    const b = await createOrg(app);
    await createMember(app, a);
    await createMember(app, a);
    await createMember(app, b);
    const nos = async (org: string) =>
      (await app`select member_no from members where org_id = ${org} order by member_no`).map((r) => r.member_no);
    expect(await nos(a)).toEqual([1, 2]);
    expect(await nos(b)).toEqual([1]);
  });

  it("refuses a second active member with the same email or phone, in the same org only", async () => {
    const a = await createOrg(app);
    const b = await createOrg(app);
    await createMember(app, a, { email: "same@example.test", phone: "+628111111111" });
    expect(await sqlState(createMember(app, a, { email: "SAME@example.test", phone: "+628111111112" }))).toBe("23505");
    expect(await sqlState(createMember(app, a, { email: "other@example.test", phone: "+628111111111" }))).toBe("23505");
    await createMember(app, b, { email: "same@example.test", phone: "+628111111111" });
  });

  it("app role can insert into the ledger but not update, delete or truncate it", async () => {
    const org = await createOrg(app);
    const member = await createMember(app, org);
    await app`insert into stamp_ledger (org_id, member_id, kind, delta, source, source_ref)
              values (${org}, ${member}, 'earn', 1, 'runchise_sale', 'sale-1')`;
    expect(await sqlState(app`update stamp_ledger set delta = 5 where member_id = ${member}`)).toBe("42501");
    expect(await sqlState(app`delete from stamp_ledger where member_id = ${member}`)).toBe("42501");
    expect(await sqlState(app`truncate stamp_ledger`)).toBe("42501");
    const [{ delta }] = await app`select delta from stamp_ledger where member_id = ${member}`;
    expect(delta).toBe(1);
  });

  it("refuses ledger mutation even for the owner (trigger)", async () => {
    const org = await createOrg(owner);
    const member = await createMember(owner, org);
    await owner`insert into stamp_ledger (org_id, member_id, kind, delta, source, source_ref)
                values (${org}, ${member}, 'earn', 1, 'runchise_sale', 'sale-1')`;
    expect(await sqlState(owner`update stamp_ledger set delta = 5 where member_id = ${member}`)).toBe("42501");
    expect(await sqlState(owner`delete from stamp_ledger where member_id = ${member}`)).toBe("42501");
    expect(await sqlState(owner`truncate stamp_ledger`)).toBe("42501");
  });

  it("enforces a unique key per ledger source and the sign of delta per kind", async () => {
    const org = await createOrg(app);
    const member = await createMember(app, org);
    const insert = (kind: string, delta: number, ref = "r1") =>
      app`insert into stamp_ledger (org_id, member_id, kind, delta, source, source_ref)
          values (${org}, ${member}, ${kind}, ${delta}, 'runchise_sale', ${ref})`;
    await insert("earn", 2);
    expect(await sqlState(insert("earn", 2))).toBe("23505");
    await insert("reverse", -2); // same ref, different kind: allowed
    expect(await sqlState(insert("earn", -1, "r2"))).toBe("23514");
    expect(await sqlState(insert("hold", 1, "r3"))).toBe("23514");
    expect(await sqlState(insert("redeem", 1, "r4"))).toBe("23514");
    expect(await sqlState(insert("adjust", 0, "r5"))).toBe("23514");
  });

  it("keeps the audit log append-only for the app role", async () => {
    const org = await createOrg(app);
    const [admin] = await app`insert into admin_users (org_id, email, name, role)
                              values (${org}, 'a@example.test', 'A', 'owner') returning id`;
    await app`insert into audit_log (org_id, admin_user_id, action) values (${org}, ${admin.id}, 'test')`;
    expect(await sqlState(app`update audit_log set action = 'x' where org_id = ${org}`)).toBe("42501");
    expect(await sqlState(app`delete from audit_log where org_id = ${org}`)).toBe("42501");
  });

  it("does not let the app role change the schema or read migration history", async () => {
    expect(await sqlState(app`create table x (id int)`)).toBe("42501");
    expect(await sqlState(app`select * from schema_migrations`)).toBe("42501");
    const [{ rolsuper }] = await owner`select rolsuper from pg_roles where rolname = ${APP_ROLE}`;
    expect(rolsuper).toBe(false);
  });
});
