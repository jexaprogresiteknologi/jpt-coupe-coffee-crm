/**
 * Levels by rupiah spent over the last 365 days (ADR 0007). Pure: no database. A level can drop as
 * old purchases leave the window.
 */
import { z } from "zod";

export const TIER_IDS = ["bronze", "silver", "gold", "platinum"] as const;
export type TierId = (typeof TIER_IDS)[number];
export const TIER_NAMES: Record<TierId, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum" };
export const TIER_WINDOW_DAYS = 365;

const Tier = z.object({
  id: z.enum(TIER_IDS),
  /** Rupiah spent in the window needed to hold this level. */
  minSpend: z.number().int().min(0).max(1_000_000_000_000),
  benefits: z.array(z.string().trim().min(1).max(120)).max(8),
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

/** Stand-ins until the owner decides thresholds and benefits. */
export const PLACEHOLDER_TIERS: Tier[] = [
  { id: "bronze", minSpend: 0, benefits: ["Placeholder: member welcome treat"] },
  { id: "silver", minSpend: 500_000, benefits: ["Placeholder: birthday drink"] },
  { id: "gold", minSpend: 1_500_000, benefits: ["Placeholder: birthday drink", "Placeholder: early access to new menu"] },
  { id: "platinum", minSpend: 3_000_000, benefits: ["Placeholder: birthday drink", "Placeholder: early access to new menu", "Placeholder: invitation to members' evenings"] },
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
