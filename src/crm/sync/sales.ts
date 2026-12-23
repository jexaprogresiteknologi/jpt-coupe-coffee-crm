/**
 * Reads sales from Runchise and turns them into stamps (tasks E-04, E-05).
 *
 * Every run re-reads today and yesterday instead of following a forward cursor: the order in which
 * the summaries endpoint pages is unverified, and re-reading also catches late member links and
 * voids. Repeats are harmless because the ledger's unique key makes each sale earn once (ADR 0005).
 * After an outage it starts again from the last day it read, in windows the API accepts, and a
 * slower job re-reads the last 7 days for refunds made late. Sales made before the first run never
 * earn.
 *
 * `syncByMember` is the backup for when sales do not say who bought them (ADR 0006): it asks for each
 * member's sales in turn, using the API's `customer_id` filter.
 *
 * Each sale is recorded with its spend and time whether or not it earns, so a tier rule can be
 * computed from the same data later.
 */
import type { Db, Queryable } from "@/db/client";
import { balance, earn, reverse } from "../ledger";
import { errorText, log } from "../log";
import { raiseProblem } from "../problems";
import { EarnRule, stampsForSale, withinDailyCap, type SaleForRule } from "../rules";
import type { RunchiseSale } from "../runchise/api";
import { RunchiseError } from "../runchise/client";
import type { Runchise } from "../runchise";

const MAX_PAGES = 100;
/** The longest span the sales endpoints accept. */
const MAX_WINDOW_DAYS = 7;
/** After a very long outage, older sales are left to the daily totals check and a person. */
const MAX_CATCH_UP_DAYS = 60;
/** Members per run of the backup sync: with the other jobs, inside 50 requests a minute. */
export const MEMBERS_PER_RUN = 25;
/** An id no customer has. Sales returned for it mean the filter is being ignored. */
export const NO_SUCH_CUSTOMER = 999_999_999_999;
const PERSONAL = /^(customer|customer_(name|phone.*|email|address)|guest_.*|cashier_.*)$/;

type Settings = { timezone: string; rule: EarnRule | null; dailyCap: number | null; since: Date };

async function loadSettings(db: Db, orgId: string, now: Date): Promise<Settings> {
  await db`
    insert into sync_cursors (org_id, name, last_id) values (${orgId}, 'sales_start', ${now.toISOString()})
    on conflict (org_id, name) do nothing`;
  const [row] = await db`
    select s.timezone, s.earn_rule, s.daily_stamp_cap, c.last_id as since
    from settings s join sync_cursors c on c.org_id = s.org_id and c.name = 'sales_start'
    where s.org_id = ${orgId}`;
  const rule = row.earn_rule === null ? null : EarnRule.safeParse(row.earn_rule);
  if (rule && !rule.success) log.warn("the earn rule setting is not valid; no stamps are awarded");
  return {
    timezone: row.timezone,
    rule: rule?.success ? rule.data : null,
    dailyCap: row.daily_stamp_cap,
    since: new Date(row.since),
  };
}

/** YYYY-MM-DD in the outlet's timezone. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

const daysBefore = (at: Date, days: number) => new Date(at.getTime() - days * 86_400_000);

function forRule(sale: RunchiseSale): SaleForRule {
  const delivery = sale.food_delivery_order as Record<string, unknown> | null | undefined;
  return {
    delivery: Boolean(delivery && (delivery.platform_order_id || delivery.platform_display_id)),
    lines: (sale.sale_detail_transactions ?? []).map((l) => ({
      categoryId: l.product_category_id ?? null,
      quantity: l.quantity ?? l.qty ?? 0,
      unitPrice: l.price ?? l.sell_price ?? l.product_price ?? 0,
    })),
  };
}

type Window = { startDate: string; endDate: string; until: Date };

/** Splits the days from `from` to `now` (outlet time) into windows, oldest first. */
export function dateWindows(from: Date, now: Date, timeZone: string): Window[] {
  const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
  const text = (at: number) => new Date(at).toISOString().slice(0, 10);
  const last = noon(localDate(now, timeZone));
  const windows: Window[] = [];
  for (let start = noon(localDate(from, timeZone)); start <= last; start += MAX_WINDOW_DAYS * 86_400_000) {
    const end = Math.min(start + (MAX_WINDOW_DAYS - 1) * 86_400_000, last);
    windows.push({ startDate: text(start), endDate: text(end), until: end === last ? now : new Date(end) });
  }
  return windows;
}

/**
 * The first day to read: `days` back from now, or a day before the last success when that is older.
 */
function readFrom(syncedTo: Date | null, now: Date, days: number): Date {
  const usual = daysBefore(now, days);
  if (!syncedTo || daysBefore(syncedTo, 1) >= usual) return usual;
  const oldest = daysBefore(now, MAX_CATCH_UP_DAYS);
  return daysBefore(syncedTo, 1) > oldest ? daysBefore(syncedTo, 1) : oldest;
}

/** Nothing from before the CRM was switched on is read, so it never counts towards a level. */
const notBefore = (from: Date, since: Date) => (from < daysBefore(since, 1) ? daysBefore(since, 1) : from);

async function syncedTo(db: Db, orgId: string, name: string): Promise<Date | null> {
  const [row] = await db`select last_id from sync_cursors where org_id = ${orgId} and name = ${name}`;
  return row?.last_id ? new Date(row.last_id) : null;
}

async function markSynced(db: Db, orgId: string, name: string, until: Date): Promise<void> {
  await db`
    insert into sync_cursors (org_id, name, last_id) values (${orgId}, ${name}, ${until.toISOString()})
    on conflict (org_id, name) do update set last_id = excluded.last_id, updated_at = now()`;
}

/** The response as received, without names and other personal fields the CRM does not use. */
function withoutPersonalData(sale: RunchiseSale): Record<string, unknown> {
  return Object.fromEntries(Object.entries(sale).filter(([key]) => !PERSONAL.test(key)));
}

async function applySale(tx: Queryable, orgId: string, settings: Settings, sale: RunchiseSale): Promise<void> {
  const customerId = sale.customer_id ?? sale.customer?.id ?? null;
  const salesTime = sale.sales_time ? new Date(sale.sales_time) : null;
  const [member] = customerId
    ? await tx`select id from members
               where org_id = ${orgId} and runchise_customer_id = ${customerId} and status = 'active'`
    : [];

  // A row that has earned keeps the member it earned for.
  const [row] = await tx`
    insert into runchise_sales (org_id, runchise_sale_id, sales_no, receipt_no, status, runchise_customer_id,
                                member_id, sales_time, total_sales, total_refund, applied_promo_codes, raw,
                                cashier_name)
    values (${orgId}, ${sale.id}, ${sale.sales_no ?? null}, ${sale.receipt_no ?? null}, ${sale.status},
            ${customerId}, ${member?.id ?? null}, ${salesTime}, ${sale.total_sales ?? null}, ${sale.total_refund ?? 0},
            ${tx.json((sale.applied_promos ?? []) as never)}, ${tx.json(withoutPersonalData(sale) as never)},
            ${sale.cashier_employee_fullname ?? null})
    on conflict (org_id, runchise_sale_id) do update set
      status = excluded.status,
      -- Lists read by the backup sync may not name the customer; keep what is known.
      runchise_customer_id = coalesce(excluded.runchise_customer_id, runchise_sales.runchise_customer_id),
      member_id = case when runchise_sales.stamps_earned > 0 then runchise_sales.member_id else excluded.member_id end,
      total_sales = excluded.total_sales,
      -- The void list may not repeat a refund already seen.
      total_refund = greatest(excluded.total_refund, runchise_sales.total_refund),
      applied_promo_codes = excluded.applied_promo_codes,
      raw = excluded.raw,
      cashier_name = coalesce(excluded.cashier_name, runchise_sales.cashier_name),
      last_checked_at = now()
    returning member_id, stamps_earned, sales_time`;

  const earnedBy = row.stamps_earned > 0 ? (row.member_id as string) : null;

  if (sale.status === "void") {
    if (earnedBy) {
      // Idempotent: the reversal's key is the sale id.
      await reverse(tx, { orgId, memberId: earnedBy, earnRef: sale.id, stamps: "all", detail: { reason: "void" } });
    }
    return;
  }
  if (sale.status !== "ok") return;

  if (earnedBy && member?.id !== earnedBy) {
    await raiseProblem(tx, { orgId, kind: "sale_customer_changed", ref: sale.id, detail: { memberId: earnedBy } });
  }
  // Which drinks a partial refund covers is not documented, so a person decides.
  if ((sale.total_refund ?? 0) > 0 && (earnedBy || member)) {
    // The amount is part of the problem, so a second refund on the same sale is raised again.
    const detail = { memberId: earnedBy ?? member.id, refund: sale.total_refund };
    await raiseProblem(tx, { orgId, kind: "refund_needs_review", ref: sale.id, detail });
    return;
  }
  if (earnedBy || !member || !settings.rule) return;
  const at = row.sales_time as Date | null;
  if (!at || at < settings.since) return;

  const input = forRule(sale);
  if (input.lines.length === 0 || input.lines.every((l) => l.categoryId === null)) {
    await raiseProblem(tx, { orgId, kind: "sale_lines_unreadable", ref: sale.id });
    return;
  }
  const [today] = await tx`
    select coalesce(sum(stamps_earned), 0)::int as total from runchise_sales
    where org_id = ${orgId} and member_id = ${member.id} and status = 'ok'
      and (sales_time at time zone ${settings.timezone})::date = ${localDate(at, settings.timezone)}::date`;
  const stamps = withinDailyCap(stampsForSale(input, settings.rule), today.total, settings.dailyCap);
  if (stamps <= 0) return;

  await earn(tx, {
    orgId,
    memberId: member.id,
    saleRef: sale.id,
    stamps,
    detail: { salesNo: sale.sales_no ?? null, receiptNo: sale.receipt_no ?? null },
  });
  await tx`update runchise_sales set stamps_earned = ${stamps}
           where org_id = ${orgId} and runchise_sale_id = ${sale.id}`;
  log.info("stamps earned", { member: member.id, stamps, balance: await balance(tx, { orgId, memberId: member.id }) });
}

/** One sale, one transaction: a crash loses nothing and doubles nothing. */
const inTransaction = (db: Db, orgId: string, settings: Settings, sale: RunchiseSale) =>
  db.begin((tx) => applySale(tx, orgId, settings, sale));

/** Reads one window page by page. False if the page limit stopped it early. */
async function readWindow(
  db: Db,
  runchise: Runchise,
  orgId: string,
  settings: Settings,
  window: Window,
  seen: Set<string>,
): Promise<boolean> {
  let lastId: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { startDate, endDate } = window;
    const sales = await runchise.api.listSales({ locationId: runchise.locationId, startDate, endDate, lastId });
    // Stop at a page with nothing new, whatever page size or order the server uses.
    const fresh = sales.filter((s) => !seen.has(s.id));
    if (fresh.length === 0) return true;
    for (const sale of fresh) {
      seen.add(sale.id);
      await inTransaction(db, orgId, settings, sale);
    }
    lastId = sales[sales.length - 1].id;
  }
  log.warn("sales sync stopped at the page limit", { pages: MAX_PAGES });
  return false;
}

export async function syncSales(db: Db, runchise: Runchise, orgId: string, now = new Date()): Promise<number> {
  const settings = await loadSettings(db, orgId, now);
  const from = notBefore(readFrom(await syncedTo(db, orgId, "sales_synced_to"), now, 1), settings.since);
  const seen = new Set<string>();
  for (const window of dateWindows(from, now, settings.timezone)) {
    if (!(await readWindow(db, runchise, orgId, settings, window, seen))) break;
    // Saved window by window, so a long catch-up that fails halfway resumes where it was.
    await markSynced(db, orgId, "sales_synced_to", window.until);
  }
  return seen.size;
}

/** Re-reads the last 7 days, for refunds and member links made after the two-day window. */
export async function recheckRecent(db: Db, runchise: Runchise, orgId: string, now = new Date()): Promise<number> {
  const settings = await loadSettings(db, orgId, now);
  const seen = new Set<string>();
  for (const window of dateWindows(notBefore(daysBefore(now, 6), settings.since), now, settings.timezone)) {
    await readWindow(db, runchise, orgId, settings, window, seen);
  }
  return seen.size;
}

/** Voids of older sales (the last 7 days, and further back after an outage). */
export async function recheckVoids(db: Db, runchise: Runchise, orgId: string, now = new Date()): Promise<number> {
  const settings = await loadSettings(db, orgId, now);
  const from = readFrom(await syncedTo(db, orgId, "voids_checked_to"), now, 6);
  const seen = new Set<string>();
  for (const { startDate, endDate, until } of dateWindows(from, now, settings.timezone)) {
    const window = { locationId: runchise.locationId, startDate, endDate };
    for (let page = 1; page <= MAX_PAGES; page++) {
      const sales = await runchise.api.listVoidSales({ ...window, page });
      const fresh = sales.filter((s) => !seen.has(s.id) && s.status === "void");
      if (fresh.length === 0) break;
      for (const sale of fresh) {
        seen.add(sale.id);
        // Only sales already on record can have stamps to take back.
        const [known] = await db`select 1 from runchise_sales where org_id = ${orgId} and runchise_sale_id = ${sale.id}`;
        if (known) await inTransaction(db, orgId, settings, sale);
      }
    }
    await markSynced(db, orgId, "voids_checked_to", until);
  }
  return seen.size;
}

/** Asks for the sales of a customer who cannot exist. Anything listed means the filter does nothing. */
export async function customerFilterWorks(
  runchise: Runchise,
  window: { startDate: string; endDate: string },
): Promise<boolean> {
  try {
    const sales = await runchise.api.listCustomerSales({
      ...window,
      locationId: runchise.locationId,
      customerId: NO_SUCH_CUSTOMER,
      page: 1,
    });
    return sales.length === 0;
  } catch (err) {
    // Refusing an unknown customer is also a sign that the parameter is read.
    if (err instanceof RunchiseError && (err.status === 404 || err.status === 422)) return true;
    throw err;
  }
}

/** Adds the item lines when the list left them out: from the stored copy, else by reading the sale. */
async function withLines(
  db: Db,
  runchise: Runchise,
  orgId: string,
  settings: Settings,
  sale: RunchiseSale,
): Promise<RunchiseSale> {
  if (sale.sale_detail_transactions || sale.status !== "ok") return sale;
  const [known] = await db`
    select stamps_earned, raw -> 'sale_detail_transactions' as lines from runchise_sales
    where org_id = ${orgId} and runchise_sale_id = ${sale.id}`;
  if (Array.isArray(known?.lines)) return { ...sale, sale_detail_transactions: known.lines };
  const tooOld = !sale.sales_time || new Date(sale.sales_time) < settings.since;
  if (known?.stamps_earned > 0 || !settings.rule || tooOld) return sale;
  const full = await runchise.api.getSale(sale.id);
  return { ...sale, sale_detail_transactions: full.sale_detail_transactions ?? [] };
}

/**
 * Backup sync: reads the last 7 days of sales for the members who have waited longest (further back
 * after an outage). Returns how many members were read. Fails if the customer filter is not honoured.
 */
export async function syncByMember(
  db: Db,
  runchise: Runchise,
  orgId: string,
  now = new Date(),
  limit = MEMBERS_PER_RUN,
): Promise<number> {
  const settings = await loadSettings(db, orgId, now);
  const members = await db`
    select id, runchise_customer_id, sales_synced_at from members
    where org_id = ${orgId} and status = 'active' and runchise_customer_id is not null
    order by sales_checked_at nulls first, created_at limit ${limit}`;
  if (members.length === 0) return 0;
  const recent = { startDate: localDate(daysBefore(now, 6), settings.timezone), endDate: localDate(now, settings.timezone) };
  if (!(await customerFilterWorks(runchise, recent))) {
    throw new Error("the customer filter is ignored by Runchise; no stamps are awarded in by_member mode");
  }

  for (const member of members) {
    const customerId = Number(member.runchise_customer_id);
    try {
      const seen = new Set<string>();
      const from = notBefore(readFrom(member.sales_synced_at, now, 6), settings.since);
      for (const { startDate, endDate } of dateWindows(from, now, settings.timezone))
      for (let page = 1; page <= MAX_PAGES; page++) {
        const window = { startDate, endDate };
        const sales = await runchise.api.listCustomerSales({ ...window, locationId: runchise.locationId, customerId, page });
        const fresh = sales.filter((s) => !seen.has(s.id));
        if (fresh.length === 0) break;
        for (const sale of fresh) {
          seen.add(sale.id);
          const named = sale.customer_id ?? sale.customer?.id;
          if (named != null && named !== customerId) {
            throw new Error("a sale for another customer came back through the customer filter");
          }
          // One sale belongs to one member. A second claim is for a person to sort out.
          const [other] = await db`
            select member_id from runchise_sales
            where org_id = ${orgId} and runchise_sale_id = ${sale.id} and member_id <> ${member.id}`;
          if (other) {
            await raiseProblem(db, { orgId, kind: "sale_customer_changed", ref: sale.id, detail: { memberId: other.member_id } });
            continue;
          }
          const complete = await withLines(db, runchise, orgId, settings, sale);
          await inTransaction(db, orgId, settings, { ...complete, customer_id: customerId });
        }
      }
      await db`update members set sales_synced_at = ${now} where org_id = ${orgId} and id = ${member.id}`;
    } catch (err) {
      log.warn("reading a member's sales failed", { member: member.id, error: errorText(err) });
    } finally {
      // Also after a failure, so one member cannot hold up the rest.
      await db`update members set sales_checked_at = ${now} where org_id = ${orgId} and id = ${member.id}`;
    }
  }
  return members.length;
}

/**
 * Compares yesterday's number of sales in Runchise with ours (docs/crm/03-runchise-integration.md,
 * "Nightly reconciliation"). On a difference the day is read again; if it remains, a person is told.
 * Runs once per outlet day, after 03:00.
 */
export async function checkTotals(db: Db, runchise: Runchise, orgId: string, now = new Date()): Promise<"matched" | "differs" | "skipped"> {
  const settings = await loadSettings(db, orgId, now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: settings.timezone, hour: "2-digit", hourCycle: "h23" }).format(now));
  if (hour < 3) return "skipped";
  const yesterday = daysBefore(now, 1);
  const day = localDate(yesterday, settings.timezone);
  // Days before the first run were never read in full.
  if (day <= localDate(settings.since, settings.timezone)) return "skipped";
  const [done] = await db`select last_id from sync_cursors where org_id = ${orgId} and name = 'totals_checked'`;
  if (done?.last_id === day) return "skipped";

  const theirs = await runchise.api.salesCount({ locationId: runchise.locationId, startDate: day, endDate: day });
  const ours = async () => {
    const [r] = await db`
      select count(*)::int as n from runchise_sales
      where org_id = ${orgId} and status = 'ok' and (sales_time at time zone ${settings.timezone})::date = ${day}::date`;
    return r.n as number;
  };
  let count = await ours();
  if (count !== theirs) {
    await readWindow(db, runchise, orgId, settings, { startDate: day, endDate: day, until: yesterday }, new Set());
    count = await ours();
  }
  if (count !== theirs) {
    await raiseProblem(db, { orgId, kind: "totals_mismatch", ref: day, detail: { crm: count, runchise: theirs } });
  }
  await db`
    insert into sync_cursors (org_id, name, last_id) values (${orgId}, 'totals_checked', ${day})
    on conflict (org_id, name) do update set last_id = excluded.last_id, updated_at = now()`;
  return count === theirs ? "matched" : "differs";
}

/** Reads one sale a webhook pointed at. What the webhook said about it is not trusted. */
export async function readSale(
  db: Db,
  runchise: Runchise,
  orgId: string,
  saleId: string,
  now = new Date(),
): Promise<"read" | "other_outlet"> {
  const settings = await loadSettings(db, orgId, now);
  const sale = await runchise.api.getSale(saleId);
  const outlet = (sale as { location_id?: unknown }).location_id;
  if (outlet != null && Number(outlet) !== runchise.locationId) return "other_outlet";
  // A single sale may not name the customer; what the list said before still holds.
  const [known] = await db`
    select runchise_customer_id::text as customer from runchise_sales
    where org_id = ${orgId} and runchise_sale_id = ${sale.id}`;
  const customerId = sale.customer_id ?? sale.customer?.id ?? (known?.customer ? Number(known.customer) : undefined);
  await inTransaction(db, orgId, settings, { ...sale, customer_id: customerId });
  return "read";
}
