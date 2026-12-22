/** What a member has bought and earned, read from our own tables. */
import type { Queryable } from "@/db/client";
import { TIER_WINDOW_DAYS } from "../tiers";

type Who = { orgId: string; memberId: string };

export const windowStart = (now: Date) => new Date(now.getTime() - TIER_WINDOW_DAYS * 86_400_000);

/** Rupiah paid in the level window: completed sales after discounts, less refunds. */
export async function spend(db: Queryable, who: Who, now = new Date()): Promise<number> {
  const [row] = await db`
    select coalesce(sum(greatest(coalesce(total_sales, 0) - total_refund, 0)), 0)::bigint as spend
    from runchise_sales
    where org_id = ${who.orgId} and member_id = ${who.memberId} and status = 'ok'
      and sales_time >= ${windowStart(now)}`;
  return Number(row.spend);
}

export type Purchase = { at: Date; amount: number; stamps: number; voided: boolean };

export async function purchases(db: Queryable, who: Who, limit = 50): Promise<Purchase[]> {
  const rows = await db`
    select sales_time, greatest(coalesce(total_sales, 0) - total_refund, 0) as amount, stamps_earned, status
    from runchise_sales
    where org_id = ${who.orgId} and member_id = ${who.memberId} and sales_time is not null
    order by sales_time desc limit ${limit}`;
  return rows.map((r) => ({
    at: r.sales_time,
    amount: Number(r.amount),
    stamps: r.stamps_earned,
    voided: r.status === "void",
  }));
}

export type StampEvent = { at: Date; delta: number; text: string };

const TEXT: Record<string, string> = {
  earn: "Earned on a purchase",
  reverse: "Taken back: purchase cancelled",
  hold: "Set aside for a reward",
  release: "Returned: reward not used",
  redeem: "Reward used",
  adjust: "Correction by staff",
  expire: "Expired",
  opening: "Welcome stamps",
};

/** Ledger rows in plain words, newest first. No internal ids. */
export async function stampEvents(db: Queryable, who: Who, limit = 50): Promise<StampEvent[]> {
  const rows = await db`
    select kind, delta, created_at from stamp_ledger
    where org_id = ${who.orgId} and member_id = ${who.memberId}
    order by created_at desc, id limit ${limit}`;
  return rows.map((r) => ({ at: r.created_at, delta: r.delta, text: TEXT[r.kind] ?? "Stamp change" }));
}
