/**
 * The reports in docs/crm/05-admin.md, for a range of outlet business dates. Each is a plain table, so
 * the page and the CSV file show the same figures.
 */
import type { Queryable } from "@/db/client";

export type Range = { from: string; to: string };
export type Report = { id: ReportId; title: string; note: string; columns: string[]; rows: (string | number)[][] };
export const REPORT_IDS = ["summary", "members", "share", "cashiers", "stamps", "rewards"] as const;
export type ReportId = (typeof REPORT_IDS)[number];
export const MAX_RANGE_DAYS = 366;
const DEFAULT_DAYS = 30;

const DAY = 86_400_000;
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
  && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** A usable range from what was typed: the last 30 days unless both ends make sense. */
export function parseRange(from: string | null | undefined, to: string | null | undefined, today: string): Range {
  const end = to && isDay(to) && to <= today ? to : today;
  let start = from && isDay(from) && from <= end ? from : shift(end, -(DEFAULT_DAYS - 1));
  if (start < shift(end, -(MAX_RANGE_DAYS - 1))) start = shift(end, -(MAX_RANGE_DAYS - 1));
  return { from: start, to: end };
}

const percent = (part: number, whole: number) => (whole === 0 ? "-" : `${Math.round((part * 100) / whole)}%`);

type Context = { orgId: string; timezone: string; range: Range; today: string };

async function summary(db: Queryable, { orgId, timezone, range, today }: Context): Promise<Report> {
  // A visit is a day on which a member bought something, however many bills.
  const [r] = await db`
    with visits as (
      select member_id, (sales_time at time zone ${timezone})::date as day from runchise_sales
      where org_id = ${orgId} and status = 'ok' and member_id is not null and sales_time is not null
      group by 1, 2),
    firsts as (
      select member_id, min(day) as day, count(*)::int as visits from visits
      where day between ${range.from}::date and ${range.to}::date group by 1)
    select
      (select count(*) from firsts)::int as visitors,
      (select coalesce(sum(visits), 0) from firsts)::int as visits,
      (select count(*) from firsts f where f.day + 14 <= ${today}::date)::int as known14,
      (select count(*) from firsts f where f.day + 14 <= ${today}::date and exists (
        select 1 from visits v where v.member_id = f.member_id and v.day > f.day and v.day <= f.day + 14))::int as back14,
      (select count(*) from firsts f where f.day + 30 <= ${today}::date)::int as known30,
      (select count(*) from firsts f where f.day + 30 <= ${today}::date and exists (
        select 1 from visits v where v.member_id = f.member_id and v.day > f.day and v.day <= f.day + 30))::int as back30,
      (select count(*) from members m where m.org_id = ${orgId} and m.status = 'active')::int as active,
      (select count(*) from members m where m.org_id = ${orgId}
        and (m.created_at at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date)::int as joined`;
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / DAY) + 1;
  const perMonth = r.visitors === 0 ? "-" : (r.visits / r.visitors / (days / 30)).toFixed(1);
  return {
    id: "summary",
    title: "Summary",
    note: "Return rates count only members whose first visit is old enough to tell.",
    columns: ["Figure", "Value"],
    rows: [
      ["Active members", r.active],
      ["Joined in the period", r.joined],
      ["Members who visited", r.visitors],
      ["Visits", r.visits],
      ["Visits per member per month", perMonth],
      ["Came back within 14 days", `${percent(r.back14, r.known14)} (${r.back14} of ${r.known14})`],
      ["Came back within 30 days", `${percent(r.back30, r.known30)} (${r.back30} of ${r.known30})`],
    ],
  };
}

async function members(db: Queryable, { orgId, timezone, range }: Context): Promise<Report> {
  const rows = await db`
    select to_char(created_at at time zone ${timezone}, 'YYYY-MM-DD') as day, count(*)::int as n from members
    where org_id = ${orgId} and (created_at at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date
    group by 1 order by 1`;
  return { id: "members", title: "New members", note: "Days with none are left out.", columns: ["Date", "Joined"], rows: rows.map((r) => [r.day, r.n]) };
}

/** Sales per group, and how many had a member attached. */
async function attached(db: Queryable, { orgId, timezone, range }: Context, by: "day" | "cashier") {
  const rows = await db`
    select ${by === "day"
        ? db`to_char(sales_time at time zone ${timezone}, 'YYYY-MM-DD')`
        : db`coalesce(cashier_name, 'Not recorded')`} as key,
      count(*)::int as sales, count(member_id)::int as member_sales
    from runchise_sales
    where org_id = ${orgId} and status = 'ok'
      and (sales_time at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date
    group by 1 order by 1`;
  return rows.map((r) => [r.key, r.sales, r.member_sales, percent(r.member_sales, r.sales)]);
}

const shareColumns = (first: string) => [first, "Sales", "With a member", "Share"];

async function stamps(db: Queryable, { orgId, timezone, range }: Context): Promise<Report> {
  const rows = await db`
    select kind, sum(delta)::int as total from stamp_ledger
    where org_id = ${orgId} and (created_at at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date
    group by 1`;
  const by = new Map(rows.map((r) => [r.kind as string, r.total as number]));
  const [end] = await db`
    select coalesce(sum(delta), 0)::int as total from stamp_ledger
    where org_id = ${orgId} and (created_at at time zone ${timezone})::date <= ${range.to}::date`;
  const lines: [string, string][] = [
    ["Earned", "earn"],
    ["Taken back (cancelled sales)", "reverse"],
    ["Set aside for rewards", "hold"],
    ["Returned from unused codes", "release"],
    ["Corrections by staff", "adjust"],
    ["Expired", "expire"],
    ["Opening balances", "opening"],
  ];
  const values: (string | number)[][] = lines.map(([label, kind]) => [label, by.get(kind) ?? 0]);
  const net = [...by.values()].reduce((a, b) => a + b, 0);
  return {
    id: "stamps",
    title: "Stamps",
    note: "Outstanding is what members hold at the end of the period: rewards still owed.",
    columns: ["Figure", "Stamps"],
    rows: [...values, ["Net change", net], ["Outstanding", end.total]],
  };
}

async function rewards(db: Queryable, { orgId, timezone, range }: Context): Promise<Report> {
  const rows = await db`
    select r.name, count(*)::int as opened,
      count(*) filter (where c.status = 'redeemed')::int as used,
      count(*) filter (where c.status in ('expired', 'cancelled'))::int as unused
    from reward_codes c join rewards r on r.id = c.reward_id
    where c.org_id = ${orgId} and c.status <> 'failed'
      and (c.created_at at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date
    group by 1 order by 1`;
  const benefits = await db`
    select benefit_text, count(*)::int as n from benefit_uses
    where org_id = ${orgId} and (created_at at time zone ${timezone})::date between ${range.from}::date and ${range.to}::date
    group by 1 order by 1`;
  return {
    id: "rewards",
    title: "Rewards and benefits",
    note: "Codes by the day they were opened; benefits by the day they were given.",
    columns: ["Reward or benefit", "Codes opened", "Used or given", "Not used"],
    rows: [
      ...rows.map((r) => [r.name, r.opened, r.used, r.unused]),
      ...benefits.map((b) => [`Benefit: ${b.benefit_text}`, "", b.n, ""]),
    ],
  };
}

export async function buildReports(db: Queryable, orgId: string, range: Range, today: string): Promise<Report[]> {
  const [settings] = await db`select timezone from settings where org_id = ${orgId}`;
  const context: Context = { orgId, timezone: settings?.timezone ?? "Asia/Makassar", range, today };
  return [
    await summary(db, context),
    await members(db, context),
    {
      id: "share",
      title: "Member share",
      note: "Sales with a member attached. If this is low, members are not being looked up at the counter.",
      columns: shareColumns("Date"),
      rows: await attached(db, context, "day"),
    },
    { id: "cashiers", title: "By cashier", note: "Member share for each cashier.", columns: shareColumns("Cashier"), rows: await attached(db, context, "cashier") },
    await stamps(db, context),
    await rewards(db, context),
  ];
}

/** Semicolons and a byte-order mark, which spreadsheet programs set to Indonesian open correctly. */
export function toCsv(report: Report): string {
  const cell = (value: string | number) => {
    let text = String(value);
    // Text that a spreadsheet would run as a formula is shown as text. Numbers are left alone.
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text) && text !== "-") text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return "\uFEFF" + [report.columns, ...report.rows].map((row) => row.map(cell).join(";")).join("\r\n") + "\r\n";
}
