import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "../admin/audit";
import { createSession, findSession } from "../auth/sessions";
import { earn, balance } from "../ledger";
import { deleteMember } from "./delete";
import { confirmPhone, phoneCheckCode } from "./phone-check";
import { memberActivity } from "./view";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

async function setup() {
  const orgId = await createOrg(db);
  const memberId = await createMember(db, orgId);
  const row = await createAdmin(db, orgId, { role: "owner" });
  const admin: AdminIdentity = { id: row.id, orgId, name: "Owner", role: "owner" };
  await db`insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales)
           values (${orgId}, ${randomUUID()}, 'ok', ${memberId}, now(), 40000)`;
  await earn(db, { orgId, memberId, saleRef: randomUUID(), stamps: 2 });
  return { orgId, memberId, admin, who: { orgId, memberId } };
}

describe("phone confirmation", () => {
  it("hides purchases and stamp history until staff confirm the number", async () => {
    const { memberId, admin, who } = await setup();
    const before = await memberActivity(db, who);
    expect([before.confirmed, before.purchases, before.stampEvents]).toEqual([false, [], []]);
    expect(await confirmPhone(db, admin, memberId)).toBe("done");
    expect(await confirmPhone(db, admin, memberId)).toBe("already_done");
    const after = await memberActivity(db, who);
    expect([after.purchases.length, after.stampEvents.length]).toEqual([1, 1]);
  });

  it("gives a code tied to the member and the number", () => {
    const id = randomUUID();
    expect(phoneCheckCode(id, "+628111")).toMatch(/^[A-HJKMNP-Z2-9]{5}$/);
    expect(phoneCheckCode(id, "+628111")).toBe(phoneCheckCode(id, "+628111"));
    expect(phoneCheckCode(id, "+628111")).not.toBe(phoneCheckCode(id, "+628222"));
  });

  it("frees a wrongly claimed number, keeping anonymous totals", async () => {
    const { orgId, memberId, admin, who } = await setup();
    const [{ phone_e164: phone }] = await db`select phone_e164 from members where id = ${memberId}`;
    const session = await createSession(db, { orgId, subjectType: "member", subjectId: memberId });
    expect(await deleteMember(db, admin, memberId, "wrong_number")).toBe(true);
    expect(await findSession(db, session.token)).toBeNull();
    const [row] = await db`select status, name, email, phone_e164 from members where id = ${memberId}`;
    expect(row).toEqual({ status: "deleted", name: null, email: null, phone_e164: null });
    expect(await balance(db, who)).toBe(2);
    await createMember(db, orgId, { phone });
    const audit = await db`select * from audit_log where target_id = ${memberId}`;
    expect(JSON.stringify(audit)).not.toContain(phone);
  });

  it("will not remove a confirmed member as a wrong number", async () => {
    const { memberId, admin } = await setup();
    await confirmPhone(db, admin, memberId);
    expect(await deleteMember(db, admin, memberId, "wrong_number")).toBe(false);
    expect(await deleteMember(db, admin, memberId, "request")).toBe(true);
  });
});
