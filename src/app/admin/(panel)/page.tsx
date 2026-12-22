import Link from "next/link";
import { LAPSED_DAYS, memberRows, summarise } from "@/crm/admin/members";
import { TIER_IDS, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "Overview" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminOverviewPage() {
  const admin = await requireAdmin();
  const [rows, tiers, timezone] = await Promise.all([
    memberRows(db(), admin.orgId),
    getTiers(db(), admin.orgId),
    outletTimezone(admin.orgId),
  ]);
  const summary = summarise(rows, tiers);
  return (
    <section className="flex flex-col gap-8">
      <div>
        <h1 className="font-serif text-4xl text-ink">Overview</h1>
        <p className="mt-2 text-body">
          {summary.total} members, {summary.joinedThisWeek} joined in the last 7 days.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {TIER_IDS.map((id) => (
          <div key={id} className="rounded-lg bg-tile p-4">
            <dt className="font-mono text-xs uppercase tracking-widest text-muted">{TIER_NAMES[id]}</dt>
            <dd className="mt-1 font-serif text-4xl text-ink">{summary.counts[id]}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-2xl text-ink">Close to the next level</h2>
          {summary.nearly.length === 0 ? (
            <p className="mt-2 text-muted">Nobody right now.</p>
          ) : (
            <ul className="mt-2 divide-y divide-rule">
              {summary.nearly.slice(0, 10).map((m) => (
                <li key={m.id} className="flex justify-between gap-3 py-2">
                  <Link href={`/admin/members/${m.id}`} className="underline">
                    {m.name}
                  </Link>
                  <span className="text-sm text-muted">
                    {rupiah(m.toNext)} to {TIER_NAMES[m.next]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="font-serif text-2xl text-ink">No purchase in {LAPSED_DAYS} days</h2>
          {summary.lapsed.length === 0 ? (
            <p className="mt-2 text-muted">Nobody right now.</p>
          ) : (
            <ul className="mt-2 divide-y divide-rule">
              {summary.lapsed.slice(0, 10).map((m) => (
                <li key={m.id} className="flex justify-between gap-3 py-2">
                  <Link href={`/admin/members/${m.id}`} className="underline">
                    {m.name}
                  </Link>
                  <span className="text-sm text-muted">last {date(m.lastPurchase!, timezone)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
