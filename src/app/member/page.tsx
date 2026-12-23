import Link from "next/link";
import { Suspense } from "react";
import { ConfirmNumber } from "@/components/member/ConfirmNumber";
import { Benefits } from "@/components/member/Benefits";
import { MemberCard } from "@/components/member/MemberCard";
import { Heading, Loading, MemberShell } from "@/components/member/MemberShell";
import { Progress } from "@/components/member/Progress";
import { balance } from "@/crm/ledger";
import { phoneCheckCode } from "@/crm/members/phone-check";
import { getProfile } from "@/crm/members/profile";
import { memberActivity } from "@/crm/members/view";
import { memberBenefits } from "@/crm/rewards/benefits";
import { cardSize } from "@/crm/rewards/catalog";
import { standing, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { date, rupiah } from "@/lib/format";
import { requireMember } from "@/lib/member-auth";
import { outletTimezone } from "@/lib/timezone";

export default function MemberHomePage() {
  // The session is read at request time, so the page streams in behind Suspense.
  return (
    <MemberShell current="/member">
      <Suspense fallback={<Loading />}>
        <Card />
      </Suspense>
    </MemberShell>
  );
}

async function Card() {
  const member = await requireMember();
  const who = { orgId: member.orgId, memberId: member.id };
  const sql = db();
  const [activity, tiers, ledger, profile, timezone, size, given] = await Promise.all([
    memberActivity(sql, who, 3),
    getTiers(sql, member.orgId),
    balance(sql, who),
    getProfile(sql, who),
    outletTimezone(member.orgId),
    cardSize(sql, member.orgId),
    memberBenefits(sql, who),
  ]);
  const { spent, confirmed, purchases: recent } = activity;
  const level = standing(spent, tiers);
  const stamps = Math.max(0, ledger);
  const used = new Set(given.benefits.filter((b) => b.state === "used").map((b) => b.id));

  return (
    <>
      <h1 className="font-serif text-4xl text-ink">Hi, {member.name.split(/\s+/)[0]}</h1>
      <div>
        <MemberCard tier={level.tier.id} memberNo={member.memberNo} name={member.name} stamps={stamps} size={size} />
        <p className="mt-3 text-sm text-muted">
          {stamps < size ? (
            `${stamps} of ${size} stamps`
          ) : (
            <Link href="/member/rewards" className="underline">
              {stamps} stamps, enough for a reward
            </Link>
          )}
        </p>
      </div>

      {!confirmed && <ConfirmNumber code={phoneCheckCode(member.id, profile.phone)} phone={profile.phone} />}

      <Progress spent={spent} standing={level} amounts={confirmed} />

      <section className="flex flex-col gap-3">
        <Heading>Your {TIER_NAMES[level.tier.id]} benefits</Heading>
        <Benefits items={level.tier.benefits} used={used} />
      </section>
      {level.next && (
        <section className="flex flex-col gap-3 rounded-lg bg-tile p-4">
          <Heading>At {TIER_NAMES[level.next.id]}</Heading>
          <Benefits items={level.next.benefits} locked />
          <Link href="/member/levels" className="min-h-11 content-center text-sm underline">
            See all levels
          </Link>
        </section>
      )}

      <section className="flex flex-col gap-2 rounded-lg border border-rule p-4">
        <Heading>At the counter</Heading>
        {member.linked ? (
          <>
            <p className="text-base text-body">Tell the cashier your number.</p>
            <p className="font-mono text-2xl tracking-wide text-ink">{profile.phone.replace("+62", "0")}</p>
            <p className="text-sm text-muted">A QR code is coming soon.</p>
          </>
        ) : (
          <p className="text-base text-body">Your card will be ready at the counter shortly.</p>
        )}
      </section>

      {confirmed && (
      <section className="flex flex-col gap-2">
        <Heading>Recent visits</Heading>
        {recent.length === 0 ? (
          <p className="text-base text-muted">Your purchases will show up here.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {recent.map((p) => (
              <li key={p.at.toISOString()} className="flex justify-between gap-3 py-3 text-base text-body">
                <span>{date(p.at, timezone)}</span>
                <span className={p.voided ? "line-through" : ""}>{rupiah(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
    </>
  );
}
