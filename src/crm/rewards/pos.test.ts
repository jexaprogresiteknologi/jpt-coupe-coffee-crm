import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import type { AdminIdentity } from "../admin/audit";
import { balance, opening } from "../ledger";
import { deleteAndArchive } from "../members/archive";
import { posName, pushCustomers } from "../members/push";
import { createApi } from "../runchise/api";
import { createClient } from "../runchise/client";
import type { Runchise } from "../runchise";
import { readSale } from "../sync/sales";
import { saveReward } from "./catalog";
import { liveCode, openCode, settleCodes } from "./codes";
import { issuerFor, markUsedFromSales } from "./pos";

const db = appDb();
afterAll(() => db.end());

/** A Runchise that records requests and answers from a table of `METHOD /path`. */
function fake(answers: Record<string, unknown>) {
  const calls: { route: string; body: unknown }[] = [];
  const client = createClient({
    apiKey: "k",
    limiter: { acquire: async () => {} },
    sleep: async () => {},
    fetch: async (url, init) => {
      const route = `${init?.method} ${new URL(url as URL).pathname.replace("/api/public", "")}`;
      calls.push({ route, body: init?.body ? JSON.parse(init.body as string) : undefined });
      if (!(route in answers)) return new Response("", { status: 404 });
      return new Response(JSON.stringify(answers[route]));
    },
  });
  return { calls, runchise: { api: createApi(client), locationId: 3 } as Runchise };
}

async function setup() {
  const orgId = await createOrg(db);
  const owner = await createAdmin(db, orgId, { role: "owner" });
  const admin: AdminIdentity = { id: owner.id, orgId, name: "O", role: "owner" };
  const memberId = await createMember(db, orgId, { name: "Ada", phone: "+6281200000999" });
  await db`update members set phone_verified_at = now(), runchise_customer_id = 42 where id = ${memberId}`;
  return { orgId, admin, memberId, who: { orgId, memberId } };
}

const created = { generated_ids: [900], success_count: 1 };

describe("reward codes in the cashier app", () => {
  async function withCode() {
    const s = await setup();
    await db`update settings set redeem_method = 'runchise_promo' where org_id = ${s.orgId}`;
    await opening(db, { ...s.who, ref: "o", stamps: 10 });
    const rewardId = (await saveReward(db, s.admin, { name: "Drink", stampCost: 4, runchisePromoId: 7, active: true }))!;
    const api = fake({
      "POST /promos/7/promo_codes": created,
      "PATCH /promos/7/promo_codes/900/deactivate": {},
      "GET /sale_transactions/summaries": { sale_transactions: [] },
    });
    const opened = await openCode(db, s.who, rewardId, { issuer: issuerFor(db, s.orgId, api.runchise, "by_sale") });
    if (opened.status !== "opened") throw new Error(opened.status);
    return { ...s, api, code: opened.code.code };
  }
  const saleWith = (orgId: string, memberId: string, code: string) =>
    db`insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales, applied_promo_codes)
       values (${orgId}, ${randomUUID()}, 'ok', ${memberId}, now(), 1000, ${db.json([{ promo_code: code }])})`;

  it("creates a single-use code and deactivates it before giving stamps back", async () => {
    const { orgId, who, api, code } = await withCode();
    expect(api.calls[0]).toMatchObject({ body: { source: "array", promo_codes: [{ code, maximum_usage: 1 }] } });
    const later = new Date(Date.now() + 3_600_000);
    expect(await settleCodes(db, orgId, { issuer: issuerFor(db, orgId, api.runchise, "by_sale"), now: later })).toBe(1);
    expect(api.calls.map((c) => c.route)).toContain("PATCH /promos/7/promo_codes/900/deactivate");
    expect(await balance(db, who)).toBe(10);
  });

  it("marks a code used when a sale shows it, and flags one seen after release", async () => {
    const { orgId, who, memberId, code } = await withCode();
    await saleWith(orgId, memberId, code);
    expect(await markUsedFromSales(db, orgId)).toBe(1);
    expect(await liveCode(db, who)).toBeNull();
    expect(await balance(db, who)).toBe(6);

    await db`update reward_codes set status = 'expired' where org_id = ${orgId}`;
    await markUsedFromSales(db, orgId);
    const [problem] = await db`select kind from sync_problems where org_id = ${orgId}`;
    expect(problem.kind).toBe("reward_used_after_release");
  });
});

describe("customer updates", () => {
  const current = { customer: { id: 42, name: "Old", address: "Jl. Mawar", email: "old@example.test" } };
  const path = "/locations/3/customers/42";

  it("sends changes once, keeping the fields the CRM does not own", async () => {
    const { orgId } = await setup();
    const api = fake({ [`GET ${path}`]: current, [`PATCH ${path}`]: {} });
    expect(await pushCustomers(db, api.runchise, orgId, { showLevel: true })).toBe(1);
    expect(await pushCustomers(db, api.runchise, orgId, { showLevel: true })).toBe(0);
    expect(api.calls[1].body).toMatchObject({ customer: { name: "Ada", address: "Jl. Mawar", phone_number: "81200000999" } });
    expect(posName("Ada", "gold", true)).toBe("Ada [Gold]");
    expect(posName("Ada", "gold", false)).toBe("Ada");
  });

  it("deactivates the customer on deletion, or raises a problem", async () => {
    const ok = await setup();
    const api = fake({ [`PATCH ${path}/archive`]: {} });
    expect(await deleteAndArchive(db, ok.admin, ok.memberId, api.runchise)).toBe(true);
    expect(api.calls.map((c) => c.route)).toEqual([`PATCH ${path}/archive`]);

    const off = await setup();
    expect(await deleteAndArchive(db, off.admin, off.memberId, null)).toBe(true);
    const [problem] = await db`select kind, detail from sync_problems where org_id = ${off.orgId}`;
    expect(problem).toMatchObject({ kind: "runchise_archive_failed", detail: { customerId: 42 } });
  });
});

describe("a sale a webhook pointed at", () => {
  it("is read from the API, and another outlet's is left alone", async () => {
    const { orgId } = await setup();
    const sale = { id: 55, status: "ok", total_sales: "1000.0", location_id: 3, sales_time: new Date().toISOString() };
    const api = fake({ "GET /sale_transactions/55": sale, "GET /sale_transactions/56": { ...sale, id: 56, location_id: 4 } });
    expect(await readSale(db, api.runchise, orgId, "55")).toBe("read");
    expect(await readSale(db, api.runchise, orgId, "56")).toBe("other_outlet");
    const rows = await db`select runchise_sale_id from runchise_sales where org_id = ${orgId}`;
    expect(rows.map((r) => r.runchise_sale_id)).toEqual(["55"]);
  });
});
