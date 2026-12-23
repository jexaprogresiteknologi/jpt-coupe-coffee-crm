import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Logger } from "../log";
import { createApi } from "./api";
import { runCheck } from "./check";
import { createClient } from "./client";
import { MIN_INTERVAL_MS, spacedLimiter } from "./limiter";
import { decimalToInt } from "./money";

const KEY = "secret-api-key-123";
const free = { acquire: async () => {} };
const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

/** A client whose HTTP answers come from `answers`, in order. */
function scripted(answers: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const logged: string[] = [];
  const waits: number[] = [];
  const record = (message: string, fields?: object) => logged.push(JSON.stringify({ message, ...fields }));
  const log: Logger = { info: record, warn: record, error: record };
  const client = createClient({
    apiKey: KEY,
    limiter: free,
    log,
    sleep: async (ms) => void waits.push(ms),
    fetch: (async (url: URL, init: RequestInit) => {
      calls.push({ url: String(url), init });
      const next = answers.shift() ?? new Error("no more answers");
      if (next instanceof Error) throw next;
      return next;
    }) as typeof fetch,
  });
  return { client, calls, logged, waits };
}

describe("money", () => {
  it("turns decimal strings into integers without floating point", () => {
    expect(decimalToInt("25000.0")).toBe(25000);
    expect(decimalToInt("2750.5")).toBe(2751);
    expect(decimalToInt("2750.49999")).toBe(2750);
    expect(decimalToInt("-1000.0")).toBe(-1000);
    expect(() => decimalToInt("25,000")).toThrow();
    expect(() => decimalToInt("1e5")).toThrow();
  });
});

describe("limiter", () => {
  it("spaces 120 calls over at least two minutes", async () => {
    let clock = 0;
    const limiter = spacedLimiter({ now: () => clock, sleep: async (ms) => void (clock += ms) });
    for (let i = 0; i < 120; i++) await limiter.acquire();
    expect(clock).toBeGreaterThanOrEqual(120_000);
    expect(MIN_INTERVAL_MS).toBeGreaterThanOrEqual(1200);
  });
});

describe("client", () => {
  it("sends the key as configured and never logs it or the query", async () => {
    const t = scripted([reply(200, { customers: [] })]);
    await createApi(t.client).findCustomersByPhone("081234567890");
    expect((t.calls[0].init.headers as Record<string, string>).Authorization).toBe(KEY);
    expect(t.calls[0].url).toContain("phone_number=081234567890");
    expect(t.logged.join()).not.toContain(KEY);
    expect(t.logged.join()).not.toContain("081234567890");
  });

  it("waits and repeats on 429, also for a POST", async () => {
    const t = scripted([reply(429), reply(429), reply(201, { customer: { id: 5 } })]);
    const made = await createApi(t.client).createCustomer(1, { name: "A", email: "a@example.test", phoneNumber: "812" });
    expect(made.id).toBe(5);
    expect(t.waits).toEqual([1000, 2000]);
  });

  it("retries a read after a server error but never a POST", async () => {
    const get = scripted([reply(502), new Error("timeout"), reply(200, { customers: [] })]);
    await createApi(get.client).findCustomersByPhone("0812");
    expect(get.calls).toHaveLength(3);

    const post = scripted([reply(500), reply(201, { customer: { id: 1 } })]);
    await expect(createApi(post.client).createCustomer(1, { name: "A", email: "a@b.test", phoneNumber: "8" })).rejects.toThrow("500");
    expect(post.calls).toHaveLength(1);
  });

  it("does not retry a refused request, and raises on an unexpected shape", async () => {
    const refused = scripted([reply(401, { message: "bad key" })]);
    await expect(createApi(refused.client).findCustomersByPhone("0812")).rejects.toMatchObject({ kind: "http", status: 401 });
    expect(refused.calls).toHaveLength(1);

    const odd = scripted([reply(200, { data: [] })]);
    await expect(createApi(odd.client).findCustomersByPhone("0812")).rejects.toMatchObject({ kind: "schema" });

    const empty = scripted([reply(204)]);
    await expect(empty.client.request("PATCH", "/x", z.undefined())).resolves.toBeUndefined();
  });
});

describe("check command", () => {
  const sale = {
    id: 1,
    status: "ok",
    customer_name: "Private Person",
    sale_detail_transactions: [{ product_category_id: 3, quantity: "1.0", price: "20000.0" }],
  };
  const answers = (extra: object) => [
    reply(200, { locations: [{ id: 9, name: "Outlet" }] }),
    reply(200, { product_categories: [{ id: 3, name: "Coffee" }] }),
    reply(200, { sale_transactions: [{ ...sale, ...extra }] }),
  ];
  /** The daily totals and promo steps, which come last. */
  const tail = () => [reply(200, { sales_count: 1 }), reply(200, { promos: [{ id: 7, name: "Free drink" }] })];
  const options = { locationId: 9, startDate: "2026-12-16", endDate: "2026-12-22" };

  it("fails loudly when a sale carries no customer id, without printing the name", async () => {
    const out: string[] = [];
    expect(await runCheck(scripted([...answers({}), ...tail()]).client, options, (l) => out.push(l))).toBe(false);
    expect(out.join("\n")).toContain("no sale carries a customer id");
    expect(out.join("\n")).not.toContain("Private Person");
  });

  it("passes when the id and the line fields are there", async () => {
    const out: string[] = [];
    expect(await runCheck(scripted([...answers({ customer_id: 77 }), ...tail()]).client, options, (l) => out.push(l))).toBe(true);
    expect(out.join("\n")).not.toContain("Private Person");
  });

  it.each([
    ["recommends the backup when the filter works", [], "set RUNCHISE_SYNC_MODE=by_member", true],
    ["rejects a filter that is ignored", [{ id: 5, status: "ok" }], "filter is ignored", false],
  ])("%s", async (_name, forNobody, expected, passes) => {
    const out: string[] = [];
    const found = reply(200, { customers: [{ id: 42, phone_number: "081234567890" }] });
    const none = () => reply(200, { customers: [] });
    const script = [
      ...answers({}),
      found,
      none(),
      none(),
      reply(200, { sale_transactions: forNobody }),
      reply(200, { sale_transactions: [sale] }),
      ...(passes ? tail() : [reply(200, { sales_count: 1 }), reply(200, { promos: [] })]),
    ];
    const result = await runCheck(scripted(script).client, { ...options, phone: "081234567890" }, (l) => out.push(l));
    expect(result).toBe(passes);
    expect(out.join("\n")).toContain(expected);
  });
});
