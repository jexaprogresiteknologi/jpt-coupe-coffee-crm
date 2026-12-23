/**
 * Sends changes of a member's details to their Runchise customer, optionally with the level after the
 * name so the cashier sees it on the till. Scaffolding: UNVERIFIED until tried on the live account.
 */
import { createHash } from "node:crypto";
import type { Db } from "@/db/client";
import { memberRows } from "../admin/members";
import { errorText, log } from "../log";
import type { Runchise } from "../runchise";
import { standing, TIER_NAMES, type TierId } from "../tiers";
import { getTiers } from "../tiers/store";
import { toRunchisePhone } from "./phone";

export function posName(name: string, tier: TierId, showLevel: boolean): string {
  return showLevel && tier !== "bronze" ? `${name} [${TIER_NAMES[tier]}]` : name;
}

export async function pushCustomers(
  db: Db,
  runchise: Runchise,
  orgId: string,
  options: { showLevel: boolean; limit?: number },
): Promise<number> {
  const tiers = await getTiers(db, orgId);
  const spend = new Map((await memberRows(db, orgId)).map((m) => [m.id, m.spend]));
  const members = await db`
    select id, name, email, phone_e164, runchise_customer_id::text as customer, runchise_synced_hash as hash
    from members where org_id = ${orgId} and status = 'active' and runchise_customer_id is not null
    order by created_at`;
  let sent = 0;
  for (const m of members) {
    if (sent >= (options.limit ?? 10)) break;
    const changes = {
      name: posName(m.name, standing(spend.get(m.id) ?? 0, tiers).tier.id, options.showLevel),
      email: m.email as string,
      phone_number: toRunchisePhone(m.phone_e164),
      phone_number_country_code: 62,
    };
    const hash = createHash("sha256").update(JSON.stringify(changes)).digest("hex");
    if (hash === m.hash) continue;
    try {
      await runchise.api.updateCustomer(runchise.locationId, Number(m.customer), changes);
      await db`update members set runchise_synced_hash = ${hash} where org_id = ${orgId} and id = ${m.id}`;
    } catch (err) {
      log.warn("customer update failed", { member: m.id, error: errorText(err) });
    }
    sent++;
  }
  return sent;
}
