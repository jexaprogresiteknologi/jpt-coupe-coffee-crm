import { describe, expect, it } from "vitest";
import { stampsForSale, withinDailyCap, type EarnRule, type SaleForRule } from ".";

const rule: EarnRule = { stampsPerDrink: 1, minUnitPrice: 15000, categoryIds: [1], maxPerBill: 4 };
const sale = (lines: SaleForRule["lines"], delivery = false): SaleForRule => ({ delivery, lines });
const drink = (quantity: number, unitPrice = 20000, categoryId: number | null = 1) => ({ quantity, unitPrice, categoryId });

describe("earn rule", () => {
  it.each([
    ["counts quantity", sale([drink(2), drink(1)]), 3],
    ["ignores items below the minimum price", sale([drink(1, 14999), drink(1, 15000)]), 1],
    ["ignores other categories", sale([drink(3, 20000, 2), drink(1, 20000, null)]), 0],
    ["caps a bill", sale([drink(9)]), 4],
    ["ignores delivery orders", sale([drink(2)], true), 0],
    ["ignores returned or negative lines", sale([drink(-1)]), 0],
  ])("%s", (_name, input, expected) => expect(stampsForSale(input, rule)).toBe(expected));

  it("applies the daily cap across bills", () => {
    expect(withinDailyCap(4, 6, 8)).toBe(2);
    expect(withinDailyCap(4, 9, 8)).toBe(0);
    expect(withinDailyCap(4, 9, null)).toBe(4);
  });
});
