import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import { adjust, balance, earn, hold, release } from "../ledger";
import { localDate } from "../sync/sales";
import { buildReports, parseRange, toCsv, type Report } from "./period-reports";

const db = appDb();
afterAll(() => db.end());

const ZONE = "Asia/Makassar";
const today = localDate(new Date(), ZONE);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

describe("range", () => {
  it("falls back to the last 30 days, and never exceeds a year", () => {
    expect(parseRange(null, null, "2026-12-23")).toEqual({ from: "2026-11-24", to: "2026-12-23" });
    expect(parseRange("2026-02-31", "2030-01-01", "2026-12-23")).toEqual({ from: "2026-11-24", to: "2026-12-23" });
    expect(parseRange("2026-12-20", "2026-12-01", "2026-12-23")).toEqual({ from: "2026-11-02", to: "2026-12-01" });
    expect(parseRange("2020-01-01", "2026-12-23", "2026-12-23").from).toBe("2025-12-23");
  });
});

describe("reports", () => {
  const value = (reports: Report[], id: string, label: string) =>
    reports.find((r) => r.id === id)!.rows.find((row) => row[0] === label)?.[1];

  it("agrees with the ledger and the sales", async () => {
    const orgId = await createOrg(db);
    const admin = await createAdmin(db, orgId);
    const a = await createMember(db, orgId);
    const b = await createMember(db, orgId);
    const sale = (id: string, member: string | null, at: Date, cashier: string) =>
      db`insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales, cashier_name)
         values (${orgId}, ${id}, 'ok', ${member}, ${at}, 30000, ${cashier})`;
    await sale("1", a, daysAgo(20), "Sari");
    await sale("2", a, daysAgo(18), "Sari");
    await sale("3", b, daysAgo(2), "Budi");
    await sale("4", null, daysAgo(2), "Budi");
    await earn(db, { orgId, memberId: a, saleRef: "1", stamps: 4 });
    await earn(db, { orgId, memberId: b, saleRef: "3", stamps: 2 });
    await adjust(db, { orgId, memberId: a, adjustmentId: randomUUID(), delta: 1, adminUserId: admin.id, reason: "test" });
    const codeId = randomUUID();
    await hold(db, { orgId, memberId: a, codeId, stamps: 3 });
    await release(db, { orgId, memberId: a, codeId });

    const reports = await buildReports(db, orgId, parseRange(null, null, today), today);
    expect(value(reports, "stamps", "Earned")).toBe(6);
    expect(value(reports, "stamps", "Set aside for rewards")).toBe(-3);
    expect(value(reports, "stamps", "Returned from unused codes")).toBe(3);
    expect(value(reports, "stamps", "Outstanding")).toBe((await balance(db, { orgId, memberId: a })) + 2);
    expect(value(reports, "summary", "Visits")).toBe(3);
    // Only the first member's visit is old enough to judge, and they came back.
    expect(value(reports, "summary", "Came back within 14 days")).toBe("100% (1 of 1)");
    expect(reports.find((r) => r.id === "cashiers")!.rows).toEqual([
      ["Budi", 2, 1, "50%"],
      ["Sari", 2, 2, "100%"],
    ]);
  });

  it("writes CSV that a spreadsheet reads as text", () => {
    const report: Report = { id: "members", title: "", note: "", columns: ["Name", "N"], rows: [["=1+1", -3], ['a;"b"', "-"]] };
    expect(toCsv(report)).toBe("\uFEFFName;N\r\n'=1+1;-3\r\n\"a;\"\"b\"\"\";-\r\n");
  });
});
