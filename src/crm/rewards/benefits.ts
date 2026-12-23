/**
 * Level benefits handed over at the counter. A member gets those of the level they hold now. The
 * unique key on `benefit_uses` stops a monthly or birthday benefit being given twice.
 */
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";
import { spend } from "../members/activity";
import { standing, type Benefit, type TierId } from "../tiers";
import { getTiers } from "../tiers/store";

export type BenefitState = Benefit & {
  /** `info` can't be handed over; `not_now` is a birthday benefit outside the birthday month. */
  state: "info" | "available" | "used" | "not_now";
};
export type MemberBenefits = { tier: TierId; benefits: BenefitState[] };

type Who = { orgId: string; memberId: string };

/** Year and month (1-12) where the outlet is. */
function outletMonth(now: Date, timeZone: string): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "numeric" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { year: get("year"), month: get("month") };
}

function periodKey(benefit: Benefit, now: { year: number; month: number }): string | null {
  if (benefit.limit === "monthly") return `m:${now.year}-${String(now.month).padStart(2, "0")}`;
  if (benefit.limit === "birthday_month") return `b:${now.year}`;
  return null;
}

export async function memberBenefits(db: Queryable, who: Who, now = new Date()): Promise<MemberBenefits> {
  const [settings] = await db`select timezone from settings where org_id = ${who.orgId}`;
  const [member] = await db`select birth_month from members where org_id = ${who.orgId} and id = ${who.memberId}`;
  const { tier } = standing(await spend(db, who, now), await getTiers(db, who.orgId));
  const today = outletMonth(now, settings?.timezone ?? "Asia/Makassar");
  const uses = await db`
    select benefit_id, period_key from benefit_uses where org_id = ${who.orgId} and member_id = ${who.memberId}`;
  const used = new Set(uses.map((u) => `${u.benefit_id} ${u.period_key}`));

  const benefits = tier.benefits.map((benefit): BenefitState => {
    if (benefit.limit === "info") return { ...benefit, state: "info" };
    if (benefit.limit === "birthday_month" && member?.birth_month !== today.month) return { ...benefit, state: "not_now" };
    const key = periodKey(benefit, today);
    return { ...benefit, state: key && used.has(`${benefit.id} ${key}`) ? "used" : "available" };
  });
  return { tier: tier.id, benefits };
}

export type GiveResult = "given" | "already_done" | "already_used" | "not_available" | "not_confirmed" | "not_found";

/** Records that a benefit was handed over. `requestId` is one per button press. */
export async function giveBenefit(
  db: Db,
  admin: AdminIdentity,
  input: { memberId: string; benefitId: string; requestId: string },
  now = new Date(),
): Promise<GiveResult> {
  const who = { orgId: admin.orgId, memberId: input.memberId };
  return db.begin(async (tx) => {
    const [member] = await tx`
      select status, phone_verified_at from members where org_id = ${who.orgId} and id = ${who.memberId} for update`;
    if (!member || member.status !== "active") return "not_found";
    if (!member.phone_verified_at) return "not_confirmed";

    // A repeated press answers the same whatever has changed since.
    const visitKey = `v:${input.requestId}`;
    const [repeat] = await tx`
      select 1 from benefit_uses where org_id = ${who.orgId} and member_id = ${who.memberId}
        and benefit_id = ${input.benefitId} and period_key = ${visitKey}`;
    if (repeat) return "already_done";

    const { tier, benefits } = await memberBenefits(tx, who, now);
    const benefit = benefits.find((b) => b.id === input.benefitId);
    if (!benefit || benefit.state === "info" || benefit.state === "not_now") return "not_available";
    if (benefit.state === "used") return "already_used";

    const [settings] = await tx`select timezone from settings where org_id = ${who.orgId}`;
    const key = periodKey(benefit, outletMonth(now, settings?.timezone ?? "Asia/Makassar")) ?? visitKey;
    await tx`
      insert into benefit_uses (org_id, member_id, benefit_id, period_key, tier, benefit_text, admin_user_id, created_at)
      values (${who.orgId}, ${who.memberId}, ${benefit.id}, ${key}, ${tier}, ${benefit.text}, ${admin.id}, ${now})`;
    await writeAudit(tx, admin, {
      action: "benefit.give",
      targetType: "member",
      targetId: who.memberId,
      after: { benefit: benefit.text, tier },
    });
    return "given";
  });
}
