import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Avatar, Empty, LevelBadge, Meter, PageHeader, Panel, Stat, Table, Tag, td, th, tr } from "@/components/admin/ui";
import { balance } from "@/crm/ledger";
import { purchases, spend, stampEvents } from "@/crm/members/activity";
import { phoneCheckCode } from "@/crm/members/phone-check";
import { getProfile } from "@/crm/members/profile";
import { runchiseEnabled } from "@/crm/runchise";
import { standing, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, memberNumber, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";
import { AdjustForm, DataActions, EditForm, PhoneCheck, RelinkForm, StatusButton } from "./MemberActions";

export const metadata = { title: "Member" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

const SHOWN = 20;

export default async function AdminMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const sql = db();
  const [found] = await sql`
    select member_no, status, runchise_customer_id, phone_verified_at from members
    where org_id = ${admin.orgId} and id = ${id.data} and status <> 'deleted'`;
  if (!found) notFound();
  const who = { orgId: admin.orgId, memberId: id.data };
  const [profile, spent, stamps, tiers, bought, events, timezone, settings] = await Promise.all([
    getProfile(sql, who),
    spend(sql, who),
    balance(sql, who),
    getTiers(sql, admin.orgId),
    purchases(sql, who, SHOWN),
    stampEvents(sql, who, SHOWN),
    outletTimezone(admin.orgId),
    sql`select staff_adjust_limit from settings where org_id = ${admin.orgId}`,
  ]);
  const level = standing(spent, tiers);
  const last = bought.find((p) => !p.voided);
  const facts = [
    ["Email", profile.email],
    ["Phone", profile.phone],
    ["Number", found.phone_verified_at ? "Confirmed" : "Not confirmed"],
    ["Joined", date(profile.joinedAt, timezone)],
    ["Runchise", found.runchise_customer_id ? "Linked" : "Not linked yet"],
    ["News by email", profile.marketingEmailOk ? "Yes" : "No"],
    ["News by WhatsApp", profile.marketingWaOk ? "Yes" : "No"],
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link href="/admin/members" className="self-start text-sm text-muted hover:underline">
          ← All members
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={profile.name} size="lg" />
          <div className="min-w-0 flex-1">
            <PageHeader
              title={profile.name}
              description={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs">{memberNumber(found.member_no)}</span>
                  <LevelBadge tier={level.tier.id} />
                  {found.status === "blocked" && <Tag tone="bad">Blocked</Tag>}
                </span>
              }
              actions={admin.role === "owner" && <StatusButton memberId={id.data} blocked={found.status === "blocked"} />}
            />
          </div>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Stat label="Spent, 12 months" value={rupiah(spent)} />
            <Stat label="Stamps" value={stamps} />
            <Stat label="Last purchase" value={last ? date(last.at, timezone) : "Never"} />
          </dl>

          <Panel title="Level">
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
              <span className="font-medium text-ink">{TIER_NAMES[level.tier.id]}</span>
              <span className="text-body">
                {level.next ? `${rupiah(level.toNext)} more to reach ${TIER_NAMES[level.next.id]}` : "Highest level"}
              </span>
            </div>
            <Meter percent={level.percent} label="Progress to the next level" />
          </Panel>

          <div className="grid items-start gap-4 2xl:grid-cols-2">
            <Panel title="Purchases" note={`The latest ${SHOWN}`} flush>
              {bought.length === 0 ? (
                <Empty>None yet.</Empty>
              ) : (
                <Table
                  head={
                    <>
                      <th className={th}>Date</th>
                      <th className={`${th} text-right`}>Stamps</th>
                      <th className={`${th} text-right`}>Amount</th>
                    </>
                  }
                >
                  {bought.map((p, i) => (
                    <tr key={i} className={tr}>
                      <td className={`${td} whitespace-nowrap`}>
                        {date(p.at, timezone)} {p.voided && <Tag tone="bad">Cancelled</Tag>}
                      </td>
                      <td className={`${td} text-right tabular-nums`}>{p.stamps}</td>
                      <td className={`${td} whitespace-nowrap text-right tabular-nums ${p.voided ? "text-muted line-through" : "text-ink"}`}>
                        {rupiah(p.amount)}
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
            <Panel title="Stamp history" note={`The latest ${SHOWN}`} flush>
              {events.length === 0 ? (
                <Empty>None yet.</Empty>
              ) : (
                <Table
                  head={
                    <>
                      <th className={th}>Date</th>
                      <th className={th}>What happened</th>
                      <th className={`${th} text-right`}>Change</th>
                    </>
                  }
                >
                  {events.map((e, i) => (
                    <tr key={i} className={tr}>
                      <td className={`${td} whitespace-nowrap`}>{date(e.at, timezone)}</td>
                      <td className={td}>{e.text}</td>
                      <td className={`${td} text-right font-mono tabular-nums text-ink`}>{e.delta > 0 ? `+${e.delta}` : e.delta}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Panel>
          </div>
        </div>

        <div className="grid min-w-0 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <Panel title="Details">
            <dl className="divide-y divide-rule text-sm">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-right text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 border-t border-rule pt-3">
              <EditForm memberId={id.data} details={profile} isOwner={admin.role === "owner"} />
            </div>
          </Panel>
          {!found.phone_verified_at && found.status === "active" && (
            <Panel title="Confirm the number">
              <PhoneCheck
                memberId={id.data}
                phone={profile.phone}
                code={phoneCheckCode(id.data, profile.phone)}
                canRelease={admin.role === "owner"}
              />
            </Panel>
          )}
          {admin.role === "owner" && (
            <Panel title="Runchise link">
              <RelinkForm memberId={id.data} customerId={found.runchise_customer_id?.toString() ?? ""} />
            </Panel>
          )}
          <Panel title="Correct stamps">
            <AdjustForm memberId={id.data} stamps={stamps} limit={admin.role === "owner" ? null : (settings[0]?.staff_adjust_limit ?? 5)} />
          </Panel>
          {admin.role === "owner" && (
            <Panel title="Their data">
              <DataActions
                memberId={id.data}
                memberNo={found.member_no}
                canArchive={runchiseEnabled() && Boolean(found.runchise_customer_id)}
              />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
