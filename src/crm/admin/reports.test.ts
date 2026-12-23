import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createMember, createOrg } from "@/test/helpers";
import { memberRows } from "./members";
import { monthlySpend, recentPurchases } from "./reports";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

const ZONE = "Asia/Jakarta";
const now = new Date("2026-12-15T05:00:00Z");

async function sale(orgId: string, memberId: string | null, at: string, amount: number, over: { status?: string; refund?: number } = {}) {
  await db`
    insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales, total_refund)
    values (${orgId}, ${randomUUID()}, ${over.status ?? "ok"}, ${memberId}, ${new Date(at)}, ${amount}, ${over.refund ?? 0})`;
}

describe("overview figures", () => {
  it("adds member spending by calendar month in the outlet's timezone", async () => {
    const orgId = await createOrg(db);
    const memberId = await createMember(db, orgId);
    await sale(orgId, memberId, "2026-12-10T03:00:00Z", 100_000, { refund: 30_000 });
    // 30 November in UTC is already 1 December in Jakarta.
    await sale(orgId, memberId, "2026-11-30T18:00:00Z", 50_000);
    await sale(orgId, memberId, "2026-11-02T03:00:00Z", 40_000);
    await sale(orgId, memberId, "2026-11-03T03:00:00Z", 99_000, { status: "void" });
    await sale(orgId, null, "2026-11-04T03:00:00Z", 99_000);
    // The month before the window.
    await sale(orgId, memberId, "2025-12-31T03:00:00Z", 99_000);

    const months = await monthlySpend(db, orgId, ZONE, now);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ month: "2026-01", amount: 0, purchases: 0 });
    expect(months.slice(10)).toEqual([
      { month: "2026-11", amount: 40_000, purchases: 1 },
      { month: "2026-12", amount: 120_000, purchases: 2 },
    ]);
  });

  it("lists the newest purchases and counts a member's purchases in the level window", async () => {
    const orgId = await createOrg(db);
    const memberId = await createMember(db, orgId, { name: "Regular" });
    await sale(orgId, memberId, "2026-12-01T03:00:00Z", 30_000);
    await sale(orgId, memberId, "2026-12-09T03:00:00Z", 45_000);
    await sale(orgId, memberId, "2026-12-10T03:00:00Z", 45_000, { status: "void" });
    await sale(orgId, memberId, "2025-01-01T03:00:00Z", 45_000);

    const recent = await recentPurchases(db, orgId, 2);
    expect(recent.map((p) => [p.name, p.amount])).toEqual([["Regular", 45_000], ["Regular", 30_000]]);
    expect((await memberRows(db, orgId, { now }))[0].visits).toBe(2);
  });
});
