/**
 * Checks the Runchise key and what the live account returns. Reads only, unless --write-test is given,
 * which creates one promo code on the test promo and deactivates it.
 *
 *   npm run runchise:check -- [--phone 0812...] [--sale <sale id>] [--write-test --promo-id <id>]
 *   docker compose run --rm worker node dist/cli/runchise-check.js --phone 0812...
 *
 * Needs RUNCHISE_API_KEY (and RUNCHISE_LOCATION_ID for the sales checks). Needs no database.
 */
import { runCheck } from "@/crm/runchise/check";
import { createClient } from "@/crm/runchise/client";
import { spacedLimiter } from "@/crm/runchise/limiter";
import { localDate } from "@/crm/sync/sales";

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const apiKey = process.env.RUNCHISE_API_KEY;
  if (!apiKey) throw new Error("RUNCHISE_API_KEY is not set");
  const client = createClient({
    apiKey,
    baseUrl: process.env.RUNCHISE_BASE_URL || undefined,
    limiter: spacedLimiter(),
  });
  const timezone = process.env.OUTLET_TIMEZONE || "Asia/Makassar";
  const now = new Date();
  const ok = await runCheck(
    client,
    {
      locationId: Number(process.env.RUNCHISE_LOCATION_ID) || null,
      startDate: localDate(new Date(now.getTime() - 6 * 86_400_000), timezone),
      endDate: localDate(now, timezone),
      phone: flag("--phone"),
      saleId: flag("--sale"),
      promoId: Number(flag("--promo-id")) || undefined,
      writeTest: process.argv.includes("--write-test"),
    },
    (line) => console.info(line),
  );
  console.info(ok ? "\nAll checks passed." : "\nSome checks failed. Do not set RUNCHISE_ENABLED=true yet.");
  process.exitCode = ok ? 0 : 1;
}

main().catch((err) => {
  console.error("[runchise-check] failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
