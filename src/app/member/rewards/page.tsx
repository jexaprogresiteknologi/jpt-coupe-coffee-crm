import { Suspense } from "react";
import { ConfirmNumber } from "@/components/member/ConfirmNumber";
import { Loading, MemberShell } from "@/components/member/MemberShell";
import { balance } from "@/crm/ledger";
import { phoneCheckCode } from "@/crm/members/phone-check";
import { getProfile } from "@/crm/members/profile";
import { listRewards } from "@/crm/rewards/catalog";
import { liveCode, settleCodes } from "@/crm/rewards/codes";
import { db } from "@/db/client";
import { requireMember } from "@/lib/member-auth";
import { OpenCode, RewardList } from "./RewardActions";

export const metadata = { title: "Rewards" };

export default function RewardsPage() {
  return (
    <MemberShell current="/member/rewards">
      <Suspense fallback={<Loading />}>
        <Rewards />
      </Suspense>
    </MemberShell>
  );
}

async function Rewards() {
  const member = await requireMember();
  const who = { orgId: member.orgId, memberId: member.id };
  const sql = db();
  // So a code that ran out a moment ago isn't shown, whether or not the worker has run.
  await settleCodes(sql, member.orgId, { memberId: member.id });
  const [rewards, stamps, code] = await Promise.all([
    listRewards(sql, member.orgId, { activeOnly: true }),
    balance(sql, who),
    liveCode(sql, who),
  ]);
  const profile = member.confirmed ? null : await getProfile(sql, who);

  return (
    <>
      <div>
        <h1 className="font-serif text-4xl text-ink">Rewards</h1>
        <p className="mt-1 text-base text-muted">
          You have {Math.max(0, stamps)} {stamps === 1 ? "stamp" : "stamps"}.
        </p>
      </div>
      {profile && <ConfirmNumber code={phoneCheckCode(member.id, profile.phone)} phone={profile.phone} />}
      {code && (
        <OpenCode
          code={code.code}
          reward={code.rewardName}
          stamps={code.stampCost}
          inPos={code.method === "runchise_promo"}
          closing={code.status === "expiring"}
          secondsLeft={code.secondsLeft}
        />
      )}
      {rewards.length === 0 ? (
        <p className="text-base text-muted">Rewards are coming soon. Your stamps are being kept.</p>
      ) : (
        <RewardList
          rewards={rewards.map((r) => ({ id: r.id, name: r.name, stampCost: r.stampCost }))}
          stamps={stamps}
          locked={!member.confirmed || Boolean(code)}
        />
      )}
    </>
  );
}
