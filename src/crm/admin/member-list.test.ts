import { describe, expect, it } from "vitest";
import { PLACEHOLDER_TIERS } from "../tiers";
import { listMembers, PAGE_SIZE, parseListQuery } from "./member-list";
import type { MemberRow } from "./members";

const row = (memberNo: number, over: Partial<MemberRow> = {}): MemberRow => ({
  id: String(memberNo),
  memberNo,
  name: `Member ${memberNo}`,
  phone: "+628000000000",
  status: "active",
  spend: 0,
  stamps: 0,
  visits: 0,
  lastPurchase: null,
  joinedAt: new Date("2026-01-01T00:00:00Z"),
  ...over,
});
const numbers = (rows: MemberRow[], params: Record<string, string> = {}) =>
  listMembers(rows, PLACEHOLDER_TIERS, parseListQuery(params)).members.map((m) => m.memberNo);

describe("the members list", () => {
  const rows = [
    row(1, { spend: 600_000, lastPurchase: new Date("2026-12-01T00:00:00Z") }),
    row(2, { name: "Member 10", spend: 0 }),
    row(3, { spend: 4_000_000, lastPurchase: new Date("2026-12-20T00:00:00Z") }),
  ];

  it("shows the newest member first and falls back to that for unknown input", () => {
    expect(numbers(rows)).toEqual([3, 2, 1]);
    expect(numbers(rows, { sort: "phone", dir: "sideways", page: "-2", level: "diamond" })).toEqual([3, 2, 1]);
  });

  it("sorts by the chosen column, with members who never bought as the oldest", () => {
    expect(numbers(rows, { sort: "spend" })).toEqual([3, 1, 2]);
    expect(numbers(rows, { sort: "last", dir: "asc" })).toEqual([2, 1, 3]);
    // Numbers inside names count as numbers: 1, 3, 10.
    expect(numbers(rows, { sort: "name" })).toEqual([1, 3, 2]);
  });

  it("filters by level but counts every level", () => {
    const list = listMembers(rows, PLACEHOLDER_TIERS, parseListQuery({ level: "silver" }));
    expect(list.members.map((m) => m.memberNo)).toEqual([1]);
    expect(list.counts).toEqual({ bronze: 1, silver: 1, gold: 0, platinum: 1 });
    expect([list.everyone, list.total]).toEqual([3, 1]);
  });

  it("pages, and a page past the end shows the last one", () => {
    const many = Array.from({ length: PAGE_SIZE + 2 }, (_, i) => row(i + 1));
    const last = listMembers(many, PLACEHOLDER_TIERS, parseListQuery({ page: "9" }));
    expect([last.page, last.pages]).toEqual([2, 2]);
    expect(last.members.map((m) => m.memberNo)).toEqual([2, 1]);
  });
});
