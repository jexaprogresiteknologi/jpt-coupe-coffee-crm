/** Figures for the admin overview, read from our own tables. */
import type { Queryable } from "@/db/client";

export type Month = { month: string; amount: number; purchases: number };

/** `YYYY-MM` for the month `back` months before the month `now` falls in, in the outlet timezone. */
function monthKey(now: Date, timeZone: string, back: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const index = part("year") * 12 + part("month") - 1 - back;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Member spending in each of the last `months` calendar months, oldest first, empty months included. */
export async function monthlySpend(
  db: Queryable,
  orgId: string,
  timeZone: string,
  now = new Date(),
  months = 12,
): Promise<Month[]> {
  const keys = Array.from({ length: months }, (_, i) => monthKey(now, timeZone, months - 1 - i));
  const rows = await db`
    select to_char(s.sales_time at time zone ${timeZone}, 'YYYY-MM') as month,
      sum(greatest(coalesce(s.total_sales, 0) - s.total_refund, 0))::bigint as amount, count(*)::int as purchases
    from runchise_sales s
    join members m on m.id = s.member_id and m.status <> 'deleted'
    where s.org_id = ${orgId} and s.status = 'ok'
      and (s.sales_time at time zone ${timeZone}) >= ${`${keys[0]}-01`}::date
    group by 1`;
  const found = new Map(rows.map((r) => [r.month as string, r]));
  return keys.map((month) => ({
    month,
    amount: Number(found.get(month)?.amount ?? 0),
    purchases: found.get(month)?.purchases ?? 0,
  }));
}

export type RecentPurchase = { memberId: string; name: string; at: Date; amount: number };

export async function recentPurchases(db: Queryable, orgId: string, limit = 8): Promise<RecentPurchase[]> {
  const rows = await db`
    select m.id, m.name, s.sales_time, greatest(coalesce(s.total_sales, 0) - s.total_refund, 0)::bigint as amount
    from runchise_sales s
    join members m on m.id = s.member_id and m.status <> 'deleted'
    where s.org_id = ${orgId} and s.status = 'ok' and s.sales_time is not null
    order by s.sales_time desc, s.runchise_sale_id limit ${limit}`;
  return rows.map((r) => ({ memberId: r.id, name: r.name, at: r.sales_time, amount: Number(r.amount) }));
}
