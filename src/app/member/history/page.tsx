import Link from "next/link";
import { Suspense } from "react";
import { Heading, Loading, MemberShell } from "@/components/member/MemberShell";
import { memberActivity } from "@/crm/members/view";
import { db } from "@/db/client";
import { date, rupiah } from "@/lib/format";
import { requireMember } from "@/lib/member-auth";
import { outletTimezone } from "@/lib/timezone";

export const metadata = { title: "History" };

export default function HistoryPage() {
  return (
    <MemberShell current="/member/history">
      <Suspense fallback={<Loading />}>
        <History />
      </Suspense>
    </MemberShell>
  );
}

async function History() {
  const member = await requireMember();
  const who = { orgId: member.orgId, memberId: member.id };
  const [{ confirmed, purchases: bought, stampEvents: stamps }, timezone] = await Promise.all([
    memberActivity(db(), who),
    outletTimezone(member.orgId),
  ]);
  return (
    <>
      <h1 className="font-serif text-4xl text-ink">History</h1>
      {!confirmed && (
        <p className="text-base text-body">
          Your history appears once we&apos;ve confirmed your number.{" "}
          <Link href="/member" className="underline">
            How to confirm it
          </Link>
        </p>
      )}
      <section className="flex flex-col gap-2">
        <Heading>Purchases</Heading>
        {bought.length === 0 ? (
          <p className="text-base text-muted">No purchases yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {bought.map((p, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-3 text-base text-body">
                <span>
                  {date(p.at, timezone)}
                  {p.voided && <span className="ml-2 text-sm text-muted">Cancelled</span>}
                </span>
                <span className={p.voided ? "text-muted line-through" : "text-ink"}>{rupiah(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <Heading>Stamps</Heading>
        {stamps.length === 0 ? (
          <p className="text-base text-muted">No stamps yet.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {stamps.map((s, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-3 text-base text-body">
                <span>
                  {s.text}
                  <span className="block text-sm text-muted">{date(s.at, timezone)}</span>
                </span>
                <span className="font-mono text-ink">{s.delta > 0 ? `+${s.delta}` : s.delta}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
