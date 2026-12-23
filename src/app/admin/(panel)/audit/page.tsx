import Link from "next/link";
import { REASON_LABELS } from "@/components/admin/reasons";
import { Empty, PageHeader, Panel, Table, td, th, tr } from "@/components/admin/ui";
import type { AdjustReason } from "@/crm/admin/members";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Audit log" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

const ACTIONS: Record<string, string> = {
  "admin.sign_in": "Signed in",
  "admin.owner_created": "Created an owner",
  "admin.owner_restored": "Restored an owner",
  "member.adjust_stamps": "Corrected stamps",
  "member.block": "Blocked a member",
  "member.unblock": "Unblocked a member",
  "levels.update": "Changed levels",
  "member.confirm_phone": "Confirmed a number",
  "member.delete": "Deleted a member",
  "reward.create": "Added a reward",
  "reward.update": "Changed a reward",
  "reward.redeem": "Took a reward code",
  "benefit.give": "Gave a benefit",
  "member.relink": "Changed a Runchise link",
  "problem.resolve": "Dealt with a problem",
  "settings.update": "Changed settings",
  "member.edit": "Edited a member",
  "member.export": "Downloaded a member's data",
  "admin.add": "Added an admin",
  "admin.update": "Changed an admin",
};

type Stamps = { stamps?: number; reason?: AdjustReason };

export default async function AuditPage() {
  const admin = await requireAdmin("owner");
  const [{ timezone }] = await db()`select timezone from settings where org_id = ${admin.orgId}`;
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" });
  const rows = await db()`
    select l.id, l.action, l.target_type, l.target_id, l.before, l.after, l.created_at, u.name as admin_name,
      m.name as member_name, t.name as target_admin_name
    from audit_log l
    join admin_users u on u.id = l.admin_user_id
    left join members m on l.target_type = 'member' and m.id::text = l.target_id::text and m.org_id = l.org_id
    left join admin_users t on l.target_type = 'admin_user' and t.id::text = l.target_id::text and t.org_id = l.org_id
    where l.org_id = ${admin.orgId}
    order by l.created_at desc limit 100`;

  const details = (action: string, before: Stamps | null, after: Stamps | null) =>
    action === "member.adjust_stamps" && before && after
      ? `${before.stamps} → ${after.stamps} stamps · ${after.reason ? REASON_LABELS[after.reason] : ""}`
      : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit log" description="The last 100 admin actions." />
      <Panel flush>
        {rows.length === 0 ? (
          <div className="pt-4">
            <Empty>Nothing yet.</Empty>
          </div>
        ) : (
          <div className="-mt-px">
            <Table
              head={
                <>
                  <th className={th}>When</th>
                  <th className={th}>Who</th>
                  <th className={th}>What</th>
                  <th className={th}>On</th>
                  <th className={th}>Details</th>
                </>
              }
            >
              {rows.map((r) => (
                <tr key={r.id} className={tr}>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{when.format(new Date(r.created_at))}</td>
                  <td className={`${td} whitespace-nowrap font-medium text-ink`}>{r.admin_name}</td>
                  <td className={`${td} whitespace-nowrap`}>{ACTIONS[r.action] ?? r.action}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    {r.member_name ? (
                      <Link href={`/admin/members/${r.target_id}`} className="underline">
                        {r.member_name}
                      </Link>
                    ) : (
                      (r.target_admin_name ?? "")
                    )}
                  </td>
                  <td className={`${td} w-full`}>{details(r.action, r.before, r.after)}</td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </Panel>
    </div>
  );
}
