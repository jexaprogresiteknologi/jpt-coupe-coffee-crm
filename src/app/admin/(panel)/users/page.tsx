import { PageHeader, Panel, Table, td, th, tr } from "@/components/admin/ui";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";
import { UsersManager } from "./UsersManager";

export const metadata = { title: "Admin users" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

/** The full table, with later screens, is in docs/crm/05-admin.md. */
const PERMISSIONS = [
  { action: "Counter page: look up, confirm numbers, give benefits, take codes", staff: true, cashier: true },
  { action: "Find members and see their history", staff: true, cashier: false },
  { action: "Add or remove stamps (staff have a limit)", staff: true, cashier: false },
  { action: "Resolve sync problems", staff: true, cashier: false },
  { action: "Block or delete a member", staff: false, cashier: false },
  { action: "Levels, rewards, settings, reports", staff: false, cashier: false },
  { action: "Admin users and audit log", staff: false, cashier: false },
];

export default async function AdminUsersPage() {
  const admin = await requireAdmin("owner");
  const [users, timezone] = await Promise.all([
    db()`select id, name, email, role, active, created_at from admin_users where org_id = ${admin.orgId} order by created_at`,
    outletTimezone(admin.orgId),
  ]);
  const yes = (allowed: boolean) => (allowed ? "✓" : <span className="text-muted">–</span>);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Admin users" description="Who can sign in to this panel, and what they can do." />
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_32rem]">
        <UsersManager
          users={users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            active: u.active,
            added: date(u.created_at, timezone),
          }))}
        />
        <Panel title="What each role can do" flush>
          <Table
            head={
              <>
                <th className={th}>Action</th>
                <th className={`${th} text-center`}>Owner</th>
                <th className={`${th} text-center`}>Staff</th>
                <th className={`${th} text-center`}>Cashier</th>
              </>
            }
          >
            {PERMISSIONS.map((p) => (
              <tr key={p.action} className={tr}>
                <td className={td}>{p.action}</td>
                <td className={`${td} text-center`}>✓</td>
                <td className={`${td} text-center`}>{yes(p.staff)}</td>
                <td className={`${td} text-center`}>{yes(p.cashier)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
    </div>
  );
}
