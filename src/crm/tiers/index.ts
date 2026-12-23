/**
 * Levels by rupiah spent over the last 365 days (ADR 0007). Pure: no database. A level can drop as
 * old purchases leave the window.
 */
import { z } from "zod";

export const TIER_IDS = ["bronze", "silver", "gold", "platinum"] as const;
export type TierId = (typeof TIER_IDS)[number];
export const TIER_NAMES: Record<TierId, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum" };
export const TIER_WINDOW_DAYS = 365;

/** How often a benefit can be handed over at the counter. `info` is shown, never recorded. */
export const BENEFIT_LIMITS = ["info", "every_visit", "monthly", "birthday_month"] as const;
export type BenefitLimit = (typeof BENEFIT_LIMITS)[number];
export const BENEFIT_LIMIT_NAMES: Record<BenefitLimit, string> = {
  info: "Information only",
  every_visit: "Every visit",
  monthly: "Once a month",
  birthday_month: "Once, in their birthday month",
};
export const MAX_BENEFITS = 8;

/**
 * The same wording and limit give the same id, so a benefit listed at several levels counts as one.
 * An id already stored is kept, so fixing a typo does not hand the benefit out again.
 */
export function benefitId(limit: BenefitLimit, text: string): string {
  let hash = 0x811c9dc5;
  for (const char of `${limit}|${text.trim().toLowerCase()}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  return `b${(hash >>> 0).toString(36)}`;
}

const Benefit = z.preprocess(
  // Levels saved before limits existed hold plain strings.
  (value) => (typeof value === "string" ? { text: value } : value),
  z
    .object({
      id: z.string().min(1).max(40).optional(),
      text: z.string().trim().min(1).max(120),
      limit: z.enum(BENEFIT_LIMITS).default("info"),
    })
    .transform((b) => ({ id: b.id ?? benefitId(b.limit, b.text), text: b.text, limit: b.limit })),
);
export type Benefit = z.infer<typeof Benefit>;

const Tier = z.object({
  id: z.enum(TIER_IDS),
  /** Rupiah spent in the window needed to hold this level. */
  minSpend: z.number().int().min(0).max(1_000_000_000_000),
  benefits: z
    .array(Benefit)
    .max(MAX_BENEFITS)
    .refine((list) => new Set(list.map((b) => b.id)).size === list.length, "A level lists the same benefit twice."),
});
export type Tier = z.infer<typeof Tier>;

export const Tiers = z
  .array(Tier)
  .length(TIER_IDS.length)
  .superRefine((tiers, ctx) => {
    tiers.forEach((tier, i) => {
      if (tier.id !== TIER_IDS[i]) ctx.addIssue({ code: "custom", message: "The levels must stay in order." });
      if (i === 0 && tier.minSpend !== 0) ctx.addIssue({ code: "custom", message: "Bronze starts at Rp 0." });
      if (i > 0 && tier.minSpend <= tiers[i - 1].minSpend) {
        ctx.addIssue({ code: "custom", message: `${TIER_NAMES[tier.id]} must need more than the level before it.` });
      }
    });
  });

const stand = (text: string, limit: BenefitLimit = "info"): Benefit => ({ id: benefitId(limit, text), text, limit });
const birthdayDrink = stand("Placeholder: birthday drink", "birthday_month");
const earlyAccess = stand("Placeholder: early access to new menu");

/** Stand-ins until the owner decides thresholds and benefits. */
export const PLACEHOLDER_TIERS: Tier[] = [
  { id: "bronze", minSpend: 0, benefits: [stand("Placeholder: member welcome treat")] },
  { id: "silver", minSpend: 500_000, benefits: [birthdayDrink] },
  { id: "gold", minSpend: 1_500_000, benefits: [birthdayDrink, earlyAccess] },
  { id: "platinum", minSpend: 3_000_000, benefits: [birthdayDrink, earlyAccess, stand("Placeholder: invitation to members' evenings")] },
];

export type Standing = {
  tier: Tier;
  next: Tier | null;
  /** Rupiah still needed for the next level; 0 at the top. */
  toNext: number;
  /** Whole percent of the way to the next level's threshold; 100 at the top. */
  percent: number;
};

export function standing(spend: number, tiers: Tier[]): Standing {
  let index = 0;
  while (index + 1 < tiers.length && spend >= tiers[index + 1].minSpend) index++;
  const tier = tiers[index];
  const next = tiers[index + 1] ?? null;
  if (!next) return { tier, next, toNext: 0, percent: 100 };
  return { tier, next, toNext: next.minSpend - spend, percent: Math.floor((Math.max(0, spend) * 100) / next.minSpend) };
}
