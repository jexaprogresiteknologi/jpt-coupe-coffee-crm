import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { balance } from "@/crm/ledger";
import { purchases, spend, stampEvents } from "@/crm/members/activity";
import { getProfile } from "@/crm/members/profile";
import { standing, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { requireAdmin } from "@/lib/admin-auth";
import { date, memberNumber, rupiah } from "@/lib/format";
import { outletTimezone } from "@/lib/timezone";
import { AdjustForm, StatusButton } from "./MemberActions";

export const metadata = { title: "Member" };
// Read per visit (session and live data), so navigation here may wait for the server.
export const instant = false;

export default async function AdminMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const sql = db();
  const [found] = await sql`
    select member_no, status, runchise_customer_id from members
    where org_id = ${admin.orgId} and id = ${id.data} and status <> 'deleted'`;
  if (!found) notFound();
  const who = { orgId: admin.orgId, memberId: id.data };
  const [profile, spent, stamps, tiers, bought, events, timezone, settings] = await Promise.all([
    getProfile(sql, who),
    spend(sql, who),
    balance(sql, who),
    getTiers(sql, admin.orgId),
    purchases(sql, who, 20),
    stampEvents(sql, who, 20),
    outletTimezone(admin.orgId),
    sql`select staff_adjust_limit from settings where org_id = ${admin.orgId}`,
  ]);
  const level = standing(spent, tiers);
  const facts = [
    ["Level", TIER_NAMES[level.tier.id]],
    ["Spent, 12 months", rupiah(spent)],
    ["Stamps", String(stamps)],
    ["Email", profile.email],
    ["Phone", profile.phone],
    ["Joined", date(profile.joinedAt, timezone)],
    ["Runchise", found.runchise_customer_id ? "Linked" : "Not linked yet"],
    ["News by email / WhatsApp", `${profile.marketingEmailOk ? "Yes" : "No"} / ${profile.marketingWaOk ? "Yes" : "No"}`],
  ];
  return (
    <section className="flex flex-col gap-8">
      <div>
        <Link href="/admin/members" className="text-sm underline">
          All members
        </Link>
        <h1 className="mt-2 font-serif text-4xl text-ink">{profile.name}</h1>
        <p className="font-mono text-xs uppercase text-muted">
          {memberNumber(found.member_no)}
          {found.status === "blocked" ? " · blocked" : ""}
        </p>
      </div>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-rule py-2">
            <dt className="text-muted">{label}</dt>
            <dd className="break-all text-right text-body">{value}</dd>
          </div>
        ))}
      </dl>
      <AdjustForm memberId={id.data} stamps={stamps} limit={admin.role === "owner" ? null : (settings[0]?.staff_adjust_limit ?? 5)} />
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-2xl text-ink">Purchases</h2>
          {bought.length === 0 && <p className="mt-2 text-muted">None yet.</p>}
          <ul className="mt-2 divide-y divide-rule">
            {bought.map((p, i) => (
              <li key={i} className="flex justify-between gap-3 py-2 text-sm text-body">
                <span>{date(p.at, timezone)}</span>
                <span className={p.voided ? "text-muted line-through" : ""}>{rupiah(p.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-serif text-2xl text-ink">Stamps</h2>
          {events.length === 0 && <p className="mt-2 text-muted">None yet.</p>}
          <ul className="mt-2 divide-y divide-rule">
            {events.map((e, i) => (
              <li key={i} className="flex justify-between gap-3 py-2 text-sm text-body">
                <span>
                  {date(e.at, timezone)} · {e.text}
                </span>
                <span className="font-mono">{e.delta > 0 ? `+${e.delta}` : e.delta}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {admin.role === "owner" && <StatusButton memberId={id.data} blocked={found.status === "blocked"} />}
    </section>
  );
}
