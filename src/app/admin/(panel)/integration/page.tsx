import Link from "next/link";
import { Empty, PageHeader, Panel, Stat, Table, Tag, td, th, tr } from "@/components/admin/ui";
import { openProblemCount } from "@/crm/problems";
import { locationId, runchiseStatus } from "@/crm/runchise";
import { syncRuns } from "@/crm/sync/runs";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { outletTimezone } from "@/lib/timezone";
import { TestButton } from "./TestButton";

export const metadata = { title: "Runchise" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

const JOBS: Record<string, string> = {
  "sync-sales": "Reading sales",
  "recheck-voids": "Looking for cancelled sales",
  "recheck-recent": "Looking for late refunds",
  "check-totals": "Checking yesterday's total",
  "link-members": "Linking new members",
};

export default async function IntegrationPage() {
  const admin = await requireAdmin("owner");
  const sql = db();
  const [runs, problems, location, timezone] = await Promise.all([
    syncRuns(sql, admin.orgId),
    openProblemCount(sql, admin.orgId),
    locationId(sql, admin.orgId),
    outletTimezone(admin.orgId),
  ]);
  const status = runchiseStatus();
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" });
  const jobs = runs.filter((r) => r.job in JOBS);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Runchise" description="The connection to the cashier system." />
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Connection" value={status.enabled ? "On" : "Off"} />
        <Stat label="API key" value={status.hasKey ? "Set" : "Not set"} />
        <Stat label="Outlet (location id)" value={location ?? "Not set"} />
        <Stat
          label="Open problems"
          value={problems}
          hint={
            <Link href="/admin/problems" className="underline">
              See them
            </Link>
          }
        />
      </dl>
      {!status.enabled && (
        <Panel title="How to switch it on">
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-body">
            <li>Create an API key in Runchise for the CRM only.</li>
            <li>
              The developer puts it in the server&apos;s <code>.env</code> file as <code>RUNCHISE_API_KEY</code>, with{" "}
              <code>RUNCHISE_LOCATION_ID</code>.
            </li>
            <li>
              Run <code>runchise:check</code> and follow <code>docs/runchise-handover.md</code>.
            </li>
            <li>
              Set <code>RUNCHISE_ENABLED=true</code> and restart. Keys are kept off this page on purpose.
            </li>
          </ol>
        </Panel>
      )}
      <Panel title="Test the connection" note="Reads once from Runchise and changes nothing">
        <TestButton />
      </Panel>
      <Panel title="Background work" note={`Sales are read ${status.mode === "by_member" ? "member by member" : "sale by sale"}`} flush>
        {jobs.length === 0 ? (
          <Empty>Nothing has run yet. It starts when the connection is on and the worker is running.</Empty>
        ) : (
          <Table
            head={
              <>
                <th className={th}>Job</th>
                <th className={th}>Last success</th>
                <th className={th}>Last problem</th>
              </>
            }
          >
            {jobs.map((r) => {
              const failing = r.lastErrorAt && (!r.lastSuccessAt || r.lastErrorAt > r.lastSuccessAt);
              return (
                <tr key={r.job} className={tr}>
                  <td className={td}>
                    {JOBS[r.job]} {failing && <Tag tone="bad">Failing</Tag>}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{r.lastSuccessAt ? when.format(r.lastSuccessAt) : "Never"}</td>
                  <td className={td}>{r.lastErrorAt ? `${when.format(r.lastErrorAt)}: ${r.lastError}` : "None"}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </div>
  );
}
