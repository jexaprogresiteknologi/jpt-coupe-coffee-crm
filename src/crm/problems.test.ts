import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "./admin/audit";
import { opening, reverse, earn } from "./ledger";
import { relinkMember } from "./members/relink";
import { listProblems, negativeBalances, openProblemCount, raiseProblem, resolveProblem } from "./problems";
import { testConnection } from "./runchise";

const db = appDb();
afterAll(() => db.end());

async function setup() {
  const orgId = await createOrg(db);
  const owner = await createAdmin(db, orgId, { role: "owner" });
  const admin: AdminIdentity = { id: owner.id, orgId, name: "Owner", role: "owner" };
  return { orgId, admin, memberId: await createMember(db, orgId, { name: "Ada" }) };
}

describe("problems", () => {
  it("lists with the member, and resolves once", async () => {
    const { orgId, admin, memberId } = await setup();
    await raiseProblem(db, { orgId, kind: "refund_needs_review", ref: "s1", detail: { memberId, refund: 5000 } });
    await raiseProblem(db, { orgId, kind: "duplicate_runchise_customer", ref: memberId, detail: { customerIds: [1, 2] } });
    await raiseProblem(db, { orgId, kind: "totals_mismatch", ref: "2026-12-22", detail: { crm: 1, runchise: 2 } });
    const open = await listProblems(db, orgId, "open");
    expect(open.map((p) => p.member?.name ?? null)).toEqual(["Ada", "Ada", null]);
    expect(await resolveProblem(db, admin, open[0].id, "done")).toBe(true);
    expect(await resolveProblem(db, admin, open[0].id, "again")).toBe(false);
    expect(await openProblemCount(db, orgId)).toBe(2);
    expect((await listProblems(db, orgId, "resolved"))[0]).toMatchObject({ note: "done" });
  });

  it("closes link problems when the owner picks the customer", async () => {
    const { orgId, admin, memberId } = await setup();
    const other = await createMember(db, orgId);
    await db`update members set runchise_customer_id = 5 where id = ${other}`;
    await raiseProblem(db, { orgId, kind: "duplicate_runchise_customer", ref: memberId, detail: { customerIds: [5, 6] } });
    expect(await relinkMember(db, admin, memberId, 5)).toBe("taken");
    expect(await relinkMember(db, admin, memberId, 6)).toBe("done");
    expect(await openProblemCount(db, orgId)).toBe(0);
    expect(await relinkMember(db, admin, randomUUID(), 7)).toBe("not_found");
    expect(await relinkMember(db, admin, memberId, null)).toBe("done");
  });

  it("finds balances below zero", async () => {
    const { orgId, memberId } = await setup();
    const who = { orgId, memberId };
    await earn(db, { ...who, saleRef: "a", stamps: 3 });
    await db`insert into stamp_ledger (org_id, member_id, kind, delta, source, source_ref)
             values (${orgId}, ${memberId}, 'adjust', -3, 'admin', ${randomUUID()})`;
    await reverse(db, { ...who, earnRef: "a", stamps: "all" });
    await opening(db, { ...who, ref: "o", stamps: 1 });
    expect(await negativeBalances(db, orgId)).toMatchObject([{ id: memberId, stamps: -2 }]);
  });
});

describe("connection test", () => {
  const env = { RUNCHISE_API_KEY: "test-key", RUNCHISE_LOCATION_ID: "7" };

  it("says what is missing before calling anything", async () => {
    const { orgId } = await setup();
    expect((await testConnection(db, orgId, {})).message).toContain("No API key");
    expect((await testConnection(db, orgId, { RUNCHISE_API_KEY: "k" })).message).toContain("location");
  });

  it("reports success, and failure without the key in it", async () => {
    const { orgId } = await setup();
    const ok = await testConnection(db, orgId, env, async () => new Response('{"sale_transactions":[]}'));
    expect(ok.ok).toBe(true);
    const bad = await testConnection(db, orgId, env, async () => new Response("", { status: 401 }));
    expect(bad).toEqual({ ok: false, message: "Runchise GET /sale_transactions answered 401" });
  });
});
