import { Suspense } from "react";
import { Benefits } from "@/components/member/Benefits";
import { Loading, MemberShell } from "@/components/member/MemberShell";
import { TIER_STYLE } from "@/components/member/tier-style";
import { spend } from "@/crm/members/activity";
import { standing, TIER_NAMES } from "@/crm/tiers";
import { getTiers } from "@/crm/tiers/store";
import { db } from "@/db/client";
import { rupiah } from "@/lib/format";
import { requireMember } from "@/lib/member-auth";

export const metadata = { title: "Levels" };

export default function LevelsPage() {
  return (
    <MemberShell current="/member/levels">
      <Suspense fallback={<Loading />}>
        <Levels />
      </Suspense>
    </MemberShell>
  );
}

async function Levels() {
  const member = await requireMember();
  const [spent, tiers] = await Promise.all([
    spend(db(), { orgId: member.orgId, memberId: member.id }),
    getTiers(db(), member.orgId),
  ]);
  const current = standing(spent, tiers).tier.id;
  return (
    <>
      <div>
        <h1 className="font-serif text-4xl text-ink">Levels</h1>
        <p className="mt-2 text-base text-body">
          Your level follows what you spend with us over the last 12 months.
          {member.confirmed && ` You have spent ${rupiah(spent)}.`}
        </p>
      </div>
      <ol className="flex flex-col gap-4">
        {tiers.map((tier) => (
          <li key={tier.id} className={`overflow-hidden rounded-xl border ${tier.id === current ? "border-walnut border-2" : "border-rule"}`}>
            <div
              className="flex items-center justify-between gap-3 px-4 py-3"
              style={{ background: TIER_STYLE[tier.id].card, color: TIER_STYLE[tier.id].ink }}
            >
              <h2 className="font-serif text-2xl">{TIER_NAMES[tier.id]}</h2>
              <span className="font-mono text-xs">{tier.minSpend === 0 ? "On joining" : `From ${rupiah(tier.minSpend)}`}</span>
            </div>
            <div className="flex flex-col gap-3 p-4">
              {tier.id === current && <p className="font-mono text-xs uppercase tracking-widest text-walnut">Your level</p>}
              <Benefits items={tier.benefits} locked={spent < tier.minSpend} />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
