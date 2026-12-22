import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Audit log" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AuditPage() {
  const admin = await requireAdmin("owner");
  const [{ timezone }] = await db()`select timezone from settings where org_id = ${admin.orgId}`;
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" });
  const rows = await db()`
    select l.id, l.action, l.target_type, l.target_id, l.created_at, u.name as admin_name
    from audit_log l join admin_users u on u.id = l.admin_user_id
    where l.org_id = ${admin.orgId}
    order by l.created_at desc limit 100`;
  return (
    <section>
      <h1 className="font-serif text-4xl text-ink">Audit log</h1>
      <p className="mt-2 text-sm text-muted">The last 100 admin actions. Filters come with A-01.</p>
      <ul className="mt-6 divide-y divide-rule">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-1 py-3 text-body md:flex-row md:justify-between">
            <span>
              <span className="font-mono text-sm">{r.action}</span>
              {r.target_type ? <span className="text-muted"> · {r.target_type}</span> : null}
            </span>
            <span className="text-sm text-muted">
              {r.admin_name} · {when.format(new Date(r.created_at))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
