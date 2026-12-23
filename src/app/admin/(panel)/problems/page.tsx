import { Empty, MemberLink, PageHeader, Panel, Table, td, th, tr } from "@/components/admin/ui";
import { listProblems, negativeBalances, type Problem } from "@/crm/problems";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, memberNumber, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";
import { LinkChoice, ResolveForm } from "./ProblemActions";

export const metadata = { title: "Problems" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

/** What happened and what to do about it, in plain words. */
function explain(p: Problem): { title: string; todo: string } {
  const d = p.detail as { refund?: number; crm?: number; runchise?: number; saleId?: string; customerId?: number };
  switch (p.kind) {
    case "duplicate_runchise_customer":
      return {
        title: "Several Runchise customers have this member's phone number",
        todo: "Merge them in Runchise, or choose the right one here.",
      };
    case "runchise_customer_taken":
      return {
        title: "This member's Runchise customer already belongs to another member",
        todo: "Check both members' phone numbers, then fix the wrong one.",
      };
    case "refund_needs_review":
      return {
        title: `Refund of ${rupiah(d.refund ?? 0)} on sale ${p.ref}`,
        todo: "Check what was refunded. If stamps should go back, correct them on the member's page.",
      };
    case "sale_customer_changed":
      return {
        title: `Sale ${p.ref} now names a different customer`,
        todo: "The stamps stayed with the first member. If that is wrong, correct both members' stamps.",
      };
    case "sale_lines_unreadable":
      return {
        title: `The items on sale ${p.ref} could not be read`,
        todo: "No stamps were given. Add them on the member's page if they are due, and tell the developer.",
      };
    case "totals_mismatch":
      return {
        title: `Sales on ${p.ref} don't add up: Runchise has ${d.runchise}, the CRM has ${d.crm}`,
        todo: "Compare the day's sales in Runchise. Tell the developer if it happens again.",
      };
    case "reward_used_after_release":
      return {
        title: `A reward code was used on sale ${d.saleId} after its stamps went back`,
        todo: "Take the reward's stamps off on the member's page, and tell the developer.",
      };
    case "runchise_archive_failed":
      return {
        title: `Customer ${d.customerId} could not be deactivated in Runchise`,
        todo: "The member was deleted here. Deactivate them in Runchise by hand.",
      };
    default:
      return { title: p.kind, todo: "Tell the developer." };
  }
}

export default async function ProblemsPage() {
  const admin = await requireAdmin("staff");
  const sql = db();
  const [open, resolved, negative, timezone] = await Promise.all([
    listProblems(sql, admin.orgId, "open"),
    listProblems(sql, admin.orgId, "resolved", 20),
    negativeBalances(sql, admin.orgId),
    outletTimezone(admin.orgId),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Problems" description="Things the Runchise sync could not settle on its own." />
      <Panel title="To do" note={open.length === 0 ? undefined : `${open.length} open`}>
        {open.length === 0 ? (
          <p className="text-sm text-muted">Nothing needs you.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-rule">
            {open.map((p) => {
              const { title, todo } = explain(p);
              const ids = (p.detail as { customerIds?: number[] }).customerIds;
              return (
                <li key={p.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem]">
                  <div className="flex min-w-0 flex-col gap-2 text-sm">
                    <p className="font-medium text-ink">{title}</p>
                    <p className="text-body">{todo}</p>
                    {p.member && (
                      <MemberLink id={p.member.id} name={p.member.name ?? "Deleted member"} detail={memberNumber(p.member.memberNo)} />
                    )}
                    <p className="text-xs text-muted">Found {date(p.createdAt, timezone)}</p>
                    {ids && p.member && admin.role === "owner" && <LinkChoice memberId={p.member.id} customerIds={ids} />}
                  </div>
                  <ResolveForm id={p.id} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Stamps below zero" note="Spent on a reward, then the earning sale was cancelled" flush>
        {negative.length === 0 ? (
          <Empty>Nobody.</Empty>
        ) : (
          <Table
            head={
              <>
                <th className={th}>Member</th>
                <th className={`${th} text-right`}>Stamps</th>
              </>
            }
          >
            {negative.map((m) => (
              <tr key={m.id} className={tr}>
                <td className={td}>
                  <MemberLink id={m.id} name={m.name} detail={memberNumber(m.memberNo)} />
                </td>
                <td className={`${td} text-right font-mono`}>{m.stamps}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title="Dealt with" note="The latest 20" flush>
        {resolved.length === 0 ? (
          <Empty>None yet.</Empty>
        ) : (
          <Table
            head={
              <>
                <th className={th}>Date</th>
                <th className={th}>Problem</th>
                <th className={th}>Note</th>
              </>
            }
          >
            {resolved.map((p) => (
              <tr key={p.id} className={tr}>
                <td className={`${td} whitespace-nowrap`}>{date(p.resolvedAt!, timezone)}</td>
                <td className={td}>{explain(p).title}</td>
                <td className={td}>{p.note}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
