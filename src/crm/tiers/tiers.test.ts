import { afterAll, describe, expect, it } from "vitest";
import { appDb, createMember, createOrg } from "@/test/helpers";
import { memberRows, summarise } from "../admin/members";
import { purchases, spend } from "../members/activity";
import { PLACEHOLDER_TIERS, standing, Tiers, type Tier } from ".";
import { getTiers, saveTiers } from "./store";

const db = appDb();
afterAll(() => db.end());

const NOW = new Date("2026-12-22T05:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

describe("standing", () => {
  it.each([
    [0, "bronze", 500_000, 0],
    [499_999, "bronze", 1, 99],
    [500_000, "silver", 1_000_000, 33],
    [1_500_000, "gold", 1_500_000, 50],
    [3_000_000, "platinum", 0, 100],
    [9_000_000, "platinum", 0, 100],
  ])("Rp %d is %s", (spent, tier, toNext, percent) => {
    expect(standing(spent, PLACEHOLDER_TIERS)).toMatchObject({ tier: { id: tier }, toNext, percent });
  });

  it("refuses levels out of order or with a paid entry level", () => {
    const change = (i: number, minSpend: number) => PLACEHOLDER_TIERS.map((t, n): Tier => (n === i ? { ...t, minSpend } : t));
    expect(Tiers.safeParse(PLACEHOLDER_TIERS).success).toBe(true);
    expect(Tiers.safeParse(change(0, 1)).success).toBe(false);
    expect(Tiers.safeParse(change(2, 400_000)).success).toBe(false);
    expect(Tiers.safeParse(PLACEHOLDER_TIERS.slice(0, 3)).success).toBe(false);
  });
});

describe("spend", () => {
  const sale = (orgId: string, memberId: string, id: string, total: number, at: Date, extra: { refund?: number; status?: string } = {}) =>
    db`insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales, total_refund)
       values (${orgId}, ${id}, ${extra.status ?? "ok"}, ${memberId}, ${at}, ${total}, ${extra.refund ?? 0})`;

  it("counts the last 365 days, without voids and less refunds", async () => {
    const orgId = await createOrg(db);
    const memberId = await createMember(db, orgId);
    await sale(orgId, memberId, "a", 300_000, daysAgo(1));
    await sale(orgId, memberId, "b", 100_000, daysAgo(364), { refund: 40_000 });
    await sale(orgId, memberId, "c", 900_000, daysAgo(366));
    await sale(orgId, memberId, "d", 900_000, daysAgo(2), { status: "void" });
    await sale(orgId, memberId, "e", 10_000, daysAgo(3), { refund: 25_000 });
    expect(await spend(db, { orgId, memberId }, NOW)).toBe(360_000);
    expect(await purchases(db, { orgId, memberId })).toHaveLength(5);
  });

  it("gives the admin list and summary the same figures", async () => {
    const orgId = await createOrg(db);
    const near = await createMember(db, orgId, { name: "Near Silver" });
    const gone = await createMember(db, orgId, { name: "Long Gone" });
    await createMember(db, orgId, { name: "New 100%_" });
    await sale(orgId, near, "n", 450_000, daysAgo(1));
    await sale(orgId, gone, "g", 2_000_000, daysAgo(100));

    const rows = await memberRows(db, orgId, { now: NOW });
    const summary = summarise(rows, PLACEHOLDER_TIERS, NOW);
    expect(summary.counts).toEqual({ bronze: 2, silver: 0, gold: 1, platinum: 0 });
    expect(summary.nearly.map((m) => [m.name, m.toNext])).toEqual([["Near Silver", 50_000]]);
    expect(summary.lapsed.map((m) => m.name)).toEqual(["Long Gone"]);
    expect((await memberRows(db, orgId, { search: "near", now: NOW })).map((m) => m.name)).toEqual(["Near Silver"]);
    // Wildcards are ordinary characters in a search.
    expect((await memberRows(db, orgId, { search: "%_", now: NOW })).map((m) => m.name)).toEqual(["New 100%_"]);
  });

  it("uses the placeholders until the owner saves levels", async () => {
    const orgId = await createOrg(db);
    expect(await getTiers(db, orgId)).toEqual(PLACEHOLDER_TIERS);
    const changed = PLACEHOLDER_TIERS.map((t) => ({ ...t, minSpend: t.minSpend * 2 }));
    await saveTiers(db, orgId, changed);
    expect(await getTiers(db, orgId)).toEqual(changed);
  });
});
