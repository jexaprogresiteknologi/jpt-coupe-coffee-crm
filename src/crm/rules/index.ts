/**
 * How many stamps a sale is worth. Pure: no database, no Runchise. The numbers are the owner's
 * decision (ROADMAP O1) and have no defaults; without a rule, nothing is earned.
 */
import { z } from "zod";

export const EarnRule = z.object({
  stampsPerDrink: z.number().int().positive(),
  minUnitPrice: z.number().int().min(0),
  /** Runchise product category ids whose items earn. */
  categoryIds: z.array(z.number().int().positive()).min(1),
  maxPerBill: z.number().int().positive().nullable(),
});
export type EarnRule = z.infer<typeof EarnRule>;

export type SaleForRule = {
  /** Delivery-platform orders do not earn in v1. */
  delivery: boolean;
  lines: { categoryId: number | null; quantity: number; unitPrice: number }[];
};

export function stampsForSale(sale: SaleForRule, rule: EarnRule): number {
  if (sale.delivery) return 0;
  const drinks = sale.lines
    .filter((l) => l.categoryId !== null && rule.categoryIds.includes(l.categoryId))
    .filter((l) => l.unitPrice >= rule.minUnitPrice && l.quantity > 0)
    .reduce((sum, l) => sum + l.quantity, 0);
  const stamps = drinks * rule.stampsPerDrink;
  return rule.maxPerBill === null ? stamps : Math.min(stamps, rule.maxPerBill);
}

export function withinDailyCap(stamps: number, earnedToday: number, cap: number | null): number {
  return cap === null ? stamps : Math.max(0, Math.min(stamps, cap - earnedToday));
}
