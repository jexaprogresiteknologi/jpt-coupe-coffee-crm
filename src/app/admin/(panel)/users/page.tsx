import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Admin users" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminUsersPage() {
  const admin = await requireAdmin("owner");
  const users = await db()`
    select id, name, role, active from admin_users where org_id = ${admin.orgId} order by created_at`;
  return (
    <section>
      <h1 className="font-serif text-4xl text-ink">Admin users</h1>
      <ul className="mt-6 divide-y divide-rule">
        {users.map((u) => (
          <li key={u.id} className="flex items-center justify-between py-3 text-body">
            <span>{u.name}</span>
            <span className="font-mono text-xs uppercase text-muted">
              {u.role}
              {u.active ? "" : " · inactive"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
