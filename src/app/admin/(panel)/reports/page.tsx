import { Empty, field, PageHeader, Panel, primaryButton, quietButton, Table, td, th, tr } from "@/components/admin/ui";
import { buildReports, parseRange, type Report } from "@/crm/admin/period-reports";
import { syncMode } from "@/crm/runchise";
import { localDate } from "@/crm/sync/sales";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "Reports" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function ReportsPage(props: PageProps<"/admin/reports">) {
  const admin = await requireAdmin("owner");
  const params = await props.searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : null);
  const today = localDate(new Date(), await outletTimezone(admin.orgId));
  const range = parseRange(one("from"), one("to"), today);
  const reports = await buildReports(db(), admin.orgId, range, today);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        description={`${range.from} to ${range.to}`}
        actions={
          <form className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              From
              <input type="date" name="from" defaultValue={range.from} max={today} className={field} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              To
              <input type="date" name="to" defaultValue={range.to} max={today} className={field} />
            </label>
            <button className={primaryButton}>Show</button>
          </form>
        }
      />
      {syncMode() === "by_member" && (
        <p className="rounded-xl bg-tile px-5 py-3 text-sm text-body">
          Sales are read member by member, so sales without a member are not known: member share can&apos;t be measured.
        </p>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {reports.map((report) => (
          <ReportPanel key={report.id} report={report} query={`from=${range.from}&to=${range.to}`} />
        ))}
      </div>
    </div>
  );
}

function ReportPanel({ report, query }: { report: Report; query: string }) {
  return (
    <Panel
      title={report.title}
      note={report.note}
      flush
      action={
        <a href={`/api/admin/reports?report=${report.id}&${query}`} download className={quietButton}>
          CSV
        </a>
      }
    >
      {report.rows.length === 0 ? (
        <Empty>Nothing in this period.</Empty>
      ) : (
        <div className="max-h-[32rem] overflow-y-auto">
          <Table
            head={report.columns.map((column, i) => (
              <th key={column} className={`${th} ${i > 0 ? "text-right" : ""}`}>
                {column}
              </th>
            ))}
          >
            {report.rows.map((row, n) => (
              <tr key={n} className={tr}>
                {row.map((value, i) => (
                  <td key={i} className={`${td} ${i > 0 ? "text-right tabular-nums" : "text-ink"} ${report.columns[i] === "Date" ? "whitespace-nowrap" : ""}`}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </Table>
        </div>
      )}
    </Panel>
  );
}
