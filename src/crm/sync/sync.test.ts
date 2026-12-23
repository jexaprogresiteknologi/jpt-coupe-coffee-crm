import { randomInt } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appDb, createMember, createOrg } from "@/test/helpers";
import { balance } from "../ledger";
import { linkMember, unlinkedMembers } from "../members/link";
import { setEarnSettings } from "../rules/settings";
import type { Runchise } from "../runchise";
import { RunchiseError } from "../runchise/client";
import { databaseLimiter } from "../runchise/limiter";
import { SaleShape, type RunchiseCustomer } from "../runchise/api";
import { raiseProblem } from "../problems";
import { recordRun, syncRuns } from "./runs";
import { checkTotals, dateWindows, recheckRecent, recheckVoids, syncByMember, syncSales } from "./sales";

const db = appDb();
afterAll(() => db.end());

/** An in-memory Runchise. Sales are served newest first, two to a page. */
function fakeRunchise() {
  const state = { customers: [] as RunchiseCustomer[], sales: [] as object[], created: 0, down: false, count: 0 };
  const parsed = () => [...state.sales].reverse().map((s) => SaleShape.parse(s));
  const owners = new Map<string, number>();
  const calls = { getSale: 0, ignoreFilter: false };
  const api = {
    async listCustomerSales({ customerId, page }: { customerId: number; page: number }) {
      if (page > 1) return [];
      // As the backup expects to find it: no customer on the sale, lines left out.
      return parsed()
        .filter((s) => calls.ignoreFilter || owners.get(s.id) === customerId)
        .map((s) => ({ ...s, sale_detail_transactions: undefined }));
    },
    async getSale(id: string) {
      calls.getSale++;
      return parsed().find((s) => s.id === id)!;
    },
    async findCustomersByPhone(phone: string) {
      if (state.down) throw new RunchiseError("network", "down");
      return state.customers.filter((c) => c.phone_number === phone);
    },
    async createCustomer(_location: number, input: { phoneNumber: string }) {
      const customer = { id: randomInt(1, 1e9), phone_number: input.phoneNumber, phone_number_country_code: 62, status: "active" };
      state.customers.push(customer);
      state.created++;
      return customer;
    },
    async listSales({ lastId }: { lastId?: string }) {
      const all = parsed();
      const from = lastId ? all.findIndex((s) => s.id === lastId) + 1 : 0;
      return all.slice(from, from + 2);
    },
    async salesCount() {
      return state.count;
    },
    async listVoidSales({ page }: { page: number }) {
      return page === 1 ? parsed().filter((s) => s.status === "void") : [];
    },
  };
  return { state, owners, calls, runchise: { api, locationId: 1 } as unknown as Runchise };
}

const NOW = new Date("2026-12-22T05:00:00Z");
const at = (iso: string) => iso;
let nextId = 0;
const newSale = (customerId: number | null, quantity = 1, extra: object = {}) => ({
  id: `${Date.now()}${++nextId}`,
  status: "ok",
  customer_id: customerId,
  customer_name: "Private Person",
  sales_time: at("2026-12-22T05:30:00Z"),
  total_sales: "40000.0",
  sale_detail_transactions: [{ product_category_id: 1, quantity: `${quantity}.0`, price: "20000.0" }],
  ...extra,
});

let orgId: string;
let memberId: string;
let fake: ReturnType<typeof fakeRunchise>;
let customerId: number;
const stamps = () => balance(db, { orgId, memberId });

beforeEach(async () => {
  orgId = await createOrg(db);
  memberId = await createMember(db, orgId);
  fake = fakeRunchise();
  customerId = randomInt(1, 1e9);
  await db`update members set runchise_customer_id = ${customerId} where id = ${memberId}`;
  await setEarnSettings(db, orgId, { stampsPerDrink: 1, minUnitPrice: 15000, categoryIds: [1], maxPerBill: null }, 8);
  await syncSales(db, fake.runchise, orgId, NOW); // first run: sets the starting point
});

describe("sales sync", () => {
  it("earns once however often the same pages are read, across pages", async () => {
    fake.state.sales.push(newSale(customerId, 1), newSale(customerId, 2), newSale(customerId, 1), newSale(null));
    await syncSales(db, fake.runchise, orgId, NOW);
    await syncSales(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(4);
    const rows = await db`select total_sales, raw from runchise_sales where org_id = ${orgId}`;
    expect(rows).toHaveLength(4);
    expect(JSON.stringify(rows)).not.toContain("Private Person");
  });

  it("gives nothing for sales before the first run, unknown customers or without a rule", async () => {
    fake.state.sales.push(newSale(customerId, 1, { sales_time: "2026-12-21T05:00:00Z" }), newSale(customerId + 1));
    await syncSales(db, fake.runchise, orgId, NOW);
    await setEarnSettings(db, orgId, null, null);
    fake.state.sales.push(newSale(customerId));
    await syncSales(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(0);
  });

  it("applies the daily cap across bills", async () => {
    fake.state.sales.push(newSale(customerId, 5), newSale(customerId, 5), newSale(customerId, 5));
    await syncSales(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(8);
  });

  it("takes the stamps back once when a sale is voided, found by either job", async () => {
    const first = newSale(customerId, 2);
    const second = newSale(customerId, 3);
    fake.state.sales.push(first, second);
    await syncSales(db, fake.runchise, orgId, NOW);
    first.status = "void";
    await syncSales(db, fake.runchise, orgId, NOW);
    second.status = "void";
    await recheckVoids(db, fake.runchise, orgId, NOW);
    await recheckVoids(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(0);
    const rows = await db`select delta from stamp_ledger where org_id = ${orgId} and kind = 'reverse'`;
    expect(rows.map((r) => r.delta).sort()).toEqual([-2, -3]);
  });

  it("leaves refunds and unreadable lines to a person", async () => {
    const refunded = newSale(customerId, 2);
    fake.state.sales.push(refunded);
    await syncSales(db, fake.runchise, orgId, NOW);
    Object.assign(refunded, { total_refund: "20000.0" });
    fake.state.sales.push(newSale(customerId, 1, { sale_detail_transactions: [{ quantity: "1.0" }] }));
    await syncSales(db, fake.runchise, orgId, NOW);
    await syncSales(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(2);
    const problems = await db`select kind from sync_problems where org_id = ${orgId} order by kind`;
    expect(problems.map((p) => p.kind)).toEqual(["refund_needs_review", "sale_lines_unreadable"]);
  });
});

describe("after an outage, and late changes", () => {
  const day = 86_400_000;
  const later = (days: number) => new Date(NOW.getTime() + days * day);

  it("cuts a long gap into windows of at most 7 days that leave no day out", () => {
    const windows = dateWindows(later(-16), NOW, "Asia/Makassar");
    expect(windows.map((w) => [w.startDate, w.endDate])).toEqual([
      ["2026-12-06", "2026-12-12"],
      ["2026-12-13", "2026-12-19"],
      ["2026-12-20", "2026-12-22"],
    ]);
    expect(windows.at(-1)!.until).toEqual(NOW);
  });

  it("reads the sales made while the worker was down", async () => {
    const asked: string[] = [];
    const listSales = fake.runchise.api.listSales;
    fake.runchise.api.listSales = async (q) => {
      asked.push(q.startDate);
      return listSales.call(fake.runchise.api, q);
    };
    await syncSales(db, fake.runchise, orgId, later(10));
    // From the day before the last success, not from yesterday.
    expect(asked[0]).toBe("2026-12-21");
  });

  it("notices a refund made days later, once, and again if more is refunded", async () => {
    const sale = newSale(customerId, 2);
    fake.state.sales.push(sale);
    await syncSales(db, fake.runchise, orgId, NOW);
    Object.assign(sale, { total_refund: "20000.0" });
    await recheckRecent(db, fake.runchise, orgId, later(4));
    const open = () => db`select id from sync_problems where org_id = ${orgId} and resolved_at is null`;
    expect(await open()).toHaveLength(1);
    await db`update sync_problems set resolved_at = now() where org_id = ${orgId}`;
    await recheckRecent(db, fake.runchise, orgId, later(4));
    expect(await open()).toHaveLength(0);
    Object.assign(sale, { total_refund: "30000.0" });
    await recheckRecent(db, fake.runchise, orgId, later(4));
    expect(await open()).toHaveLength(1);
  });

  it("brings back a resolved link problem that is still true", async () => {
    const problem = { orgId, kind: "duplicate_runchise_customer" as const, ref: memberId, detail: { customerIds: [1, 2] } };
    await raiseProblem(db, problem);
    await db`update sync_problems set resolved_at = now() where org_id = ${orgId}`;
    await raiseProblem(db, problem);
    expect(await db`select id from sync_problems where org_id = ${orgId} and resolved_at is null`).toHaveLength(1);
  });

  it("keeps the cashier's name in its own column only", async () => {
    fake.state.sales.push(newSale(customerId, 1, { cashier_employee_fullname: "Kasir Satu" }));
    await syncSales(db, fake.runchise, orgId, NOW);
    const [row] = await db`select cashier_name, raw from runchise_sales where org_id = ${orgId}`;
    expect(row.cashier_name).toBe("Kasir Satu");
    expect(JSON.stringify(row.raw)).not.toContain("Kasir Satu");
  });

  it("records when a job worked and when it failed", async () => {
    await recordRun(db, orgId, "sync-sales", async () => {});
    await expect(recordRun(db, orgId, "sync-sales", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    const [run] = await syncRuns(db, orgId);
    expect(run.lastSuccessAt).toBeInstanceOf(Date);
    expect(run.lastError).toBe("boom");
  });
});

describe("linking", () => {
  const person = async () => {
    const national = `812${String(randomInt(0, 1e8)).padStart(8, "0")}`;
    const id = await createMember(db, orgId, { phone: `+62${national}` });
    return { id, national };
  };
  const linkedTo = async (id: string) =>
    Number((await db`select runchise_customer_id from members where id = ${id}`)[0].runchise_customer_id) || null;
  const customer = (phone: string) => ({ id: randomInt(1, 1e9), phone_number: phone, status: "active" });

  it("links an existing customer whichever way the number is stored", async () => {
    const m = await person();
    const existing = customer(`0${m.national}`);
    fake.state.customers.push(existing);
    expect(await linkMember(db, fake.runchise, { orgId, memberId: m.id })).toBe("linked");
    expect(await linkedTo(m.id)).toBe(existing.id);
    expect(fake.state.created).toBe(0);
  });

  it("creates one when there is none, once even if two attempts race", async () => {
    const m = await person();
    const results = await Promise.all([1, 2].map(() => linkMember(db, fake.runchise, { orgId, memberId: m.id })));
    expect(results.filter((r) => r === "created")).toHaveLength(1);
    expect(fake.state.created).toBe(1);
  });

  it("leaves duplicates to staff and stops retrying them", async () => {
    const m = await person();
    fake.state.customers.push(customer(m.national), customer(m.national));
    expect(await linkMember(db, fake.runchise, { orgId, memberId: m.id })).toBe("needs_staff");
    expect(await linkedTo(m.id)).toBeNull();
    expect(await unlinkedMembers(db, orgId)).toEqual([]);
  });

  it("stays unlinked while Runchise is down and links later", async () => {
    const m = await person();
    fake.state.down = true;
    await expect(linkMember(db, fake.runchise, { orgId, memberId: m.id })).rejects.toThrow();
    expect(await unlinkedMembers(db, orgId)).toEqual([m.id]);
    fake.state.down = false;
    expect(await linkMember(db, fake.runchise, { orgId, memberId: m.id })).toBe("created");
  });
});

describe("shared limiter", () => {
  it("spaces calls made through separate instances", async () => {
    const limiters = [databaseLimiter(db, orgId, 100), databaseLimiter(db, orgId, 100)];
    const started = Date.now();
    await Promise.all([0, 1, 2, 3, 4].map((i) => limiters[i % 2].acquire()));
    expect(Date.now() - started).toBeGreaterThanOrEqual(390);
  });
});

describe("backup sync, by member", () => {
  const sell = (owner: number, quantity: number) => {
    const sale = newSale(null, quantity);
    fake.state.sales.push(sale);
    fake.owners.set(sale.id, owner);
    return sale;
  };
  const another = async () => {
    const id = await createMember(db, orgId);
    const customer = randomInt(1, 1e9);
    await db`update members set runchise_customer_id = ${customer} where id = ${id}`;
    return { id, customer };
  };

  it("gives each member their own stamps once, reading each sale's lines once", async () => {
    const other = await another();
    sell(customerId, 2);
    sell(other.customer, 3);
    await syncByMember(db, fake.runchise, orgId, NOW);
    await syncByMember(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(2);
    expect(await balance(db, { orgId, memberId: other.id })).toBe(3);
    expect(fake.calls.getSale).toBe(2);
  });

  it("awards nothing when the filter is ignored", async () => {
    await another();
    sell(customerId, 2);
    fake.calls.ignoreFilter = true;
    await expect(syncByMember(db, fake.runchise, orgId, NOW)).rejects.toThrow("filter is ignored");
    const [row] = await db`select count(*)::int as n from stamp_ledger where org_id = ${orgId}`;
    expect(row.n).toBe(0);
  });

  it("takes members in turns", async () => {
    const other = await another();
    sell(customerId, 1);
    sell(other.customer, 1);
    await syncByMember(db, fake.runchise, orgId, NOW, 1);
    await syncByMember(db, fake.runchise, orgId, new Date(NOW.getTime() + 60_000), 1);
    expect(await stamps()).toBe(1);
    expect(await balance(db, { orgId, memberId: other.id })).toBe(1);
  });

  it("still takes stamps back when a void list names no customer", async () => {
    const sale = sell(customerId, 2);
    await syncByMember(db, fake.runchise, orgId, NOW);
    sale.status = "void";
    await recheckVoids(db, fake.runchise, orgId, NOW);
    expect(await stamps()).toBe(0);
  });
});

describe("nightly totals", () => {
  const NEXT_DAY = new Date("2026-12-23T05:00:00Z");
  const problems = async () =>
    (await db`select ref, detail from sync_problems where org_id = ${orgId} and kind = 'totals_mismatch'`).map((p) => p);

  it("matches, reading a missed sale first, once a day", async () => {
    // The first run was on the 20th, so the 22nd is a whole day.
    await db`update sync_cursors set last_id = '2026-12-20T00:00:00Z' where org_id = ${orgId} and name = 'sales_start'`;
    fake.state.sales.push(newSale(customerId), newSale(null));
    fake.state.count = 2;
    expect(await checkTotals(db, fake.runchise, orgId, NEXT_DAY)).toBe("matched");
    expect(await checkTotals(db, fake.runchise, orgId, NEXT_DAY)).toBe("skipped");
    expect(await problems()).toEqual([]);
  });

  it("tells a person when the day still does not add up", async () => {
    await db`update sync_cursors set last_id = '2026-12-20T00:00:00Z' where org_id = ${orgId} and name = 'sales_start'`;
    fake.state.sales.push(newSale(customerId));
    fake.state.count = 3;
    expect(await checkTotals(db, fake.runchise, orgId, NEXT_DAY)).toBe("differs");
    expect(await problems()).toMatchObject([{ ref: "2026-12-22", detail: { crm: 1, runchise: 3 } }]);
  });

  it("skips days from before the first run, and the small hours", async () => {
    expect(await checkTotals(db, fake.runchise, orgId, NEXT_DAY)).toBe("skipped");
    await db`update sync_cursors set last_id = '2026-12-20T00:00:00Z' where org_id = ${orgId} and name = 'sales_start'`;
    // 02:00 in Makassar.
    expect(await checkTotals(db, fake.runchise, orgId, new Date("2026-12-22T18:00:00Z"))).toBe("skipped");
  });
});
