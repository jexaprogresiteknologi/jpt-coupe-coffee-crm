import { Avatar, PageHeader, Panel, Table, Tag, td, th, tr } from "@/components/admin/ui";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "Admin users" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

/** What is built today. The full table, with later screens, is in docs/crm/05-admin.md. */
const PERMISSIONS = [
  { action: "Find members and see their history", staff: true },
  { action: "Add or remove stamps", staff: true, note: "staff have a limit per correction" },
  { action: "Block or unblock a member", staff: false },
  { action: "Change levels and benefits", staff: false },
  { action: "See admin users and the audit log", staff: false },
];

export default async function AdminUsersPage() {
  const admin = await requireAdmin("owner");
  const [users, timezone] = await Promise.all([
    db()`select id, name, email, role, active, created_at from admin_users where org_id = ${admin.orgId} order by created_at`,
    outletTimezone(admin.orgId),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Admin users" description="Adding and removing people from this page isn't built yet." />
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Panel flush>
          <div className="-mt-px">
            <Table
              head={
                <>
                  <th className={th}>Name</th>
                  <th className={th}>Email</th>
                  <th className={th}>Role</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Added</th>
                </>
              }
            >
              {users.map((u) => (
                <tr key={u.id} className={tr}>
                  <td className={td}>
                    <span className="flex items-center gap-3 font-medium text-ink">
                      <Avatar name={u.name} />
                      {u.name}
                    </span>
                  </td>
                  <td className={td}>{u.email}</td>
                  <td className={`${td} capitalize`}>{u.role}</td>
                  <td className={td}>
                    <Tag tone={u.active ? "plain" : "bad"}>{u.active ? "Active" : "Inactive"}</Tag>
                  </td>
                  <td className={`${td} whitespace-nowrap text-right`}>{date(u.created_at, timezone)}</td>
                </tr>
              ))}
            </Table>
          </div>
        </Panel>
        <Panel title="What each role can do" flush>
          <Table
            head={
              <>
                <th className={th}>Action</th>
                <th className={`${th} text-center`}>Owner</th>
                <th className={`${th} text-center`}>Staff</th>
              </>
            }
          >
            {PERMISSIONS.map((p) => (
              <tr key={p.action} className={tr}>
                <td className={td}>
                  {p.action}
                  {p.note && <span className="block text-xs text-muted">{p.note}</span>}
                </td>
                <td className={`${td} text-center`}>✓</td>
                <td className={`${td} text-center`}>{p.staff ? "✓" : <span className="text-muted">–</span>}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </div>
  );
}
