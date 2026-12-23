/** Level filter, sorting and paging for the members table. Pure: it works on the rows already read. */
import { standing, TIER_IDS, type Standing, type Tier, type TierId } from "../tiers";
import type { MemberRow } from "./members";

export const SORTS = ["number", "name", "spend", "visits", "stamps", "last"] as const;
export type Sort = (typeof SORTS)[number];
export type Direction = "asc" | "desc";
export const PAGE_SIZE = 25;

export type ListedMember = MemberRow & { standing: Standing };

export type ListQuery = { level: TierId | null; sort: Sort; dir: Direction; page: number };

/** Reads the query string. Anything unknown falls back to the default, never to an error. */
export function parseListQuery(params: Record<string, string | string[] | undefined>): ListQuery {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const sort = SORTS.find((s) => s === one("sort")) ?? "number";
  const page = Number(one("page"));
  return {
    level: TIER_IDS.find((id) => id === one("level")) ?? null,
    sort,
    dir: one("dir") === "asc" ? "asc" : one("dir") === "desc" ? "desc" : defaultDirection(sort),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Names read A to Z; numbers and dates start with the biggest and newest. */
export const defaultDirection = (sort: Sort): Direction => (sort === "name" ? "asc" : "desc");

const COMPARE: Record<Sort, (a: MemberRow, b: MemberRow) => number> = {
  number: (a, b) => a.memberNo - b.memberNo,
  name: (a, b) => a.name.localeCompare(b.name, "en", { numeric: true }),
  spend: (a, b) => a.spend - b.spend,
  visits: (a, b) => a.visits - b.visits,
  stamps: (a, b) => a.stamps - b.stamps,
  // Members who never bought count as the oldest.
  last: (a, b) => (a.lastPurchase?.getTime() ?? 0) - (b.lastPurchase?.getTime() ?? 0),
};

export function listMembers(rows: MemberRow[], tiers: Tier[], query: ListQuery) {
  const all: ListedMember[] = rows.map((row) => ({ ...row, standing: standing(row.spend, tiers) }));
  const counts = Object.fromEntries(TIER_IDS.map((id) => [id, 0])) as Record<TierId, number>;
  for (const member of all) counts[member.standing.tier.id]++;
  const matching = query.level ? all.filter((m) => m.standing.tier.id === query.level) : all;
  const sign = query.dir === "asc" ? 1 : -1;
  matching.sort((a, b) => sign * COMPARE[query.sort](a, b) || b.memberNo - a.memberNo);
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  return {
    members: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    counts,
    everyone: all.length,
    total: matching.length,
    page,
    pages,
  };
}
