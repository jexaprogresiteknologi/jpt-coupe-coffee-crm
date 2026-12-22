/**
 * Shows or sets the earn rule. The numbers are the owner's decision (ROADMAP O1).
 *
 *   npm run earn-rule                      show
 *   npm run earn-rule -- --categories 12,13 --per-drink 1 --min-price 15000 [--max-per-bill 4] [--daily-cap 8]
 *   npm run earn-rule -- --off             stop awarding stamps
 *
 * In Docker: docker compose run --rm worker node dist/cli/earn-rule.js ...   Needs DATABASE_URL.
 * Category ids come from `runchise:check`.
 */
import { getOrgId } from "@/crm/org";
import { EarnRule } from "@/crm/rules";
import { getEarnSettings, setEarnSettings } from "@/crm/rules/settings";
import { closeDb, db } from "@/db/client";

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const optional = (name: string) => (flag(name) === undefined ? null : Number(flag(name)));

async function main() {
  const orgId = await getOrgId(db());
  if (!orgId) throw new Error("No organisation yet. Run admin:create-owner first");
  if (process.argv.includes("--off")) {
    await setEarnSettings(db(), orgId, null, null);
  } else if (process.argv.length > 2) {
    const rule = EarnRule.safeParse({
      categoryIds: (flag("--categories") ?? "").split(",").filter(Boolean).map(Number),
      stampsPerDrink: Number(flag("--per-drink")),
      minUnitPrice: Number(flag("--min-price")),
      maxPerBill: optional("--max-per-bill"),
    });
    const dailyCap = optional("--daily-cap");
    if (!rule.success || (dailyCap !== null && !(Number.isInteger(dailyCap) && dailyCap > 0))) {
      throw new Error("Usage: --categories <ids> --per-drink <n> --min-price <rupiah> [--max-per-bill <n>] [--daily-cap <n>] | --off");
    }
    await setEarnSettings(db(), orgId, rule.data, dailyCap);
  }
  console.info(JSON.stringify(await getEarnSettings(db(), orgId)));
}

main()
  .catch((err) => {
    console.error("[earn-rule] failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
