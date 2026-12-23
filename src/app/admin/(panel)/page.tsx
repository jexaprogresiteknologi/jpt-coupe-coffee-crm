import Link from "next/link";
import { redirect } from "next/navigation";
import { SpendChart } from "@/components/admin/SpendChart";
import { Empty, field, LevelDot, MemberLink, Meter, PageHeader, Panel, primaryButton, Stat, Table, td, th, tr } from "@/components/admin/ui";
import { LAPSED_DAYS, memberRows, NEARLY_PERCENT, summarise } from "@/crm/admin/members";
import { monthlySpend, recentPurchases } from "@/crm/admin/reports";
import { openProblemCount } from "@/crm/problems";
import { runchiseStatus } from "@/crm/runchise";
import { syncRuns } from "@/crm/sync/runs";
import { standing, TIER_IDS, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";
import { Warnings } from "./Warnings";

export const metadata = { title: "Overview" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

const LISTED = 6;

export default async function AdminOverviewPage() {
  const admin = await requireAdmin("cashier");
  if (admin.role === "cashier") redirect("/admin/counter");
  const timezone = await outletTimezone(admin.orgId);
  const [rows, tiers, months, recent, problems, runs] = await Promise.all([
    memberRows(db(), admin.orgId),
    getTiers(db(), admin.orgId),
    monthlySpend(db(), admin.orgId, timezone),
    recentPurchases(db(), admin.orgId, LISTED),
    openProblemCount(db(), admin.orgId),
    syncRuns(db(), admin.orgId),
  ]);
  const summary = summarise(rows, tiers);
  const active = rows.filter((r) => r.status === "active");
  const spent = active.reduce((sum, r) => sum + r.spend, 0);
  const visits = active.reduce((sum, r) => sum + r.visits, 0);
  const stamps = active.reduce((sum, r) => sum + r.stamps, 0);
  const buyers = active.filter((r) => r.lastPurchase).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        description={date(new Date(), timezone)}
        actions={
          <form action="/admin/members" role="search" className="flex gap-2">
            <input name="q" placeholder="Find a member" aria-label="Find a member" className={`${field} sm:w-72`} />
            <button className={primaryButton}>Search</button>
          </form>
        }
      />
      <Warnings problems={problems} runs={runs} runchiseOn={runchiseStatus().enabled} />

      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Members" value={summary.total} hint={`${summary.joinedThisWeek} joined in the last 7 days`} />
        <Stat
          label="Spent by members, 12 months"
          value={rupiah(spent)}
          hint={visits ? `${visits} purchases, ${rupiah(Math.round(spent / visits))} on average` : "No purchases yet"}
        />
        <Stat
          label={`Not back in ${LAPSED_DAYS} days`}
          value={summary.lapsed.length}
          hint={`Of ${buyers} members who have bought`}
        />
        <Stat label="Stamps not yet used" value={stamps} hint="Across all active members" />
      </dl>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Member spending by month" note="Purchases linked to a member, after discounts and refunds" className="xl:col-span-2">
          <SpendChart months={months} />
        </Panel>
        <Panel title="Members by level">
          <ul className="flex flex-col gap-1">
            {TIER_IDS.map((id) => {
              const count = summary.counts[id];
              const share = summary.total ? Math.round((count / summary.total) * 100) : 0;
              return (
                <li key={id}>
                  <Link href={`/admin/members?level=${id}`} className="-mx-2 block rounded-lg px-2 py-2.5 hover:bg-paper">
                    <span className="mb-2 flex items-center gap-2 text-sm">
                      <LevelDot tier={id} />
                      <span className="font-medium text-ink">{TIER_NAMES[id]}</span>
                      <span className="ml-auto font-semibold text-ink">{count}</span>
                      <span className="w-10 text-right text-xs text-muted">{share}%</span>
                    </span>
                    <Meter percent={share} label={`${TIER_NAMES[id]} share of members`} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <Panel title="Close to the next level" note={`${NEARLY_PERCENT}% of the way or more`} flush>
          {summary.nearly.length === 0 ? (
            <Empty>Nobody right now.</Empty>
          ) : (
            <Table
              head={
                <>
                  <th className={th}>Member</th>
                  <th className={`${th} hidden sm:table-cell`}>Next level</th>
                  <th className={`${th} text-right`}>Still to spend</th>
                </>
              }
            >
              {summary.nearly.slice(0, LISTED).map((m) => (
                <tr key={m.id} className={tr}>
                  <td className={td}>
                    <MemberLink id={m.id} name={m.name} />
                  </td>
                  <td className={`${td} hidden w-32 sm:table-cell`}>
                    <span className="mb-1 block text-xs">{TIER_NAMES[m.next]}</span>
                    <Meter percent={standing(m.spend, tiers).percent} label={`Progress to ${TIER_NAMES[m.next]}`} />
                  </td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{rupiah(m.toNext)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title={`Not back in ${LAPSED_DAYS} days`} note="Worth a message or a hello" flush>
          {summary.lapsed.length === 0 ? (
            <Empty>Everyone has been in recently.</Empty>
          ) : (
            <Table
              head={
                <>
                  <th className={th}>Member</th>
                  <th className={th}>Last purchase</th>
                  <th className={`${th} hidden text-right sm:table-cell`}>Spent, 12 months</th>
                </>
              }
            >
              {summary.lapsed.slice(0, LISTED).map((m) => (
                <tr key={m.id} className={tr}>
                  <td className={td}>
                    <MemberLink id={m.id} name={m.name} />
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{date(m.lastPurchase!, timezone)}</td>
                  <td className={`${td} hidden whitespace-nowrap text-right tabular-nums sm:table-cell`}>{rupiah(m.spend)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
        <Panel title="Latest purchases" flush className="lg:col-span-2 2xl:col-span-1">
          {recent.length === 0 ? (
            <Empty>No purchases yet.</Empty>
          ) : (
            <Table
              head={
                <>
                  <th className={th}>Member</th>
                  <th className={`${th} hidden sm:table-cell`}>Date</th>
                  <th className={`${th} text-right`}>Amount</th>
                </>
              }
            >
              {recent.map((p, i) => (
                <tr key={i} className={tr}>
                  <td className={td}>
                    <MemberLink id={p.memberId} name={p.name} detail={<span className="sm:hidden">{date(p.at, timezone)}</span>} />
                  </td>
                  <td className={`${td} hidden whitespace-nowrap sm:table-cell`}>{date(p.at, timezone)}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{rupiah(p.amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}
