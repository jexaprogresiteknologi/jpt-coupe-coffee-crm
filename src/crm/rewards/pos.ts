/**
 * The Runchise side of reward codes (`runchise_promo` method) and of using them up. Scaffolding:
 * UNVERIFIED until spike S-04 shows how a code entered at the till appears on a sale.
 */
import type { Db } from "@/db/client";
import { raiseProblem } from "../problems";
import { connectRunchise, syncMode, type Runchise } from "../runchise";
import { localDate, syncSales } from "../sync/sales";
import { markUsed, type PromoIssuer } from "./codes";

/** Null while Runchise is switched off. */
export async function promoIssuer(db: Db, orgId: string): Promise<PromoIssuer | null> {
  const runchise = await connectRunchise(db, orgId);
  return runchise ? issuerFor(db, orgId, runchise, syncMode()) : null;
}

export function issuerFor(db: Db, orgId: string, runchise: Runchise, mode: "by_sale" | "by_member"): PromoIssuer {
  return {
    async create(promoId, code) {
      const result = await runchise.api.createPromoCode(promoId, code);
      if (result.success_count !== 1 || result.generated_ids.length !== 1) {
        throw new Error("Runchise did not create the code");
      }
      return result.generated_ids[0];
    },

    async deactivate(promoId, code, promoCodeId) {
      const id = promoCodeId ?? (await runchise.api.findPromoCode(promoId, code));
      // Not found: creating it never reached Runchise, so there is nothing that could be used.
      if (id !== null) await runchise.api.deactivatePromoCode(promoId, id);
    },

    async usedOn(code) {
      const [found] = await db`
        select c.created_at, m.runchise_customer_id::text as customer from reward_codes c
        join members m on m.id = c.member_id
        where c.org_id = ${orgId} and c.code = ${code} order by c.created_at desc limit 1`;
      if (!found) return null;
      // Read the latest sales before saying the code went unused.
      if (mode === "by_sale") await syncSales(db, runchise, orgId);
      else if (found.customer) {
        const [settings] = await db`select timezone from settings where org_id = ${orgId}`;
        const zone = settings?.timezone ?? "Asia/Makassar";
        const sales = await runchise.api.listCustomerSales({
          locationId: runchise.locationId,
          customerId: Number(found.customer),
          startDate: localDate(found.created_at, zone),
          endDate: localDate(new Date(), zone),
          page: 1,
        });
        const hit = sales.find((s) => s.status === "ok" && JSON.stringify(s.applied_promos ?? []).includes(code));
        if (hit) return hit.id;
      }
      const [sale] = await db`
        select runchise_sale_id from runchise_sales
        where org_id = ${orgId} and status = 'ok' and applied_promo_codes::text like ${"%" + code + "%"}
          and sales_time >= ${found.created_at}::timestamptz - interval '5 minutes' limit 1`;
      return sale?.runchise_sale_id ?? null;
    },
  };
}

/**
 * Marks codes seen on stored sales as used. A code seen after its stamps were given back is for a
 * person to look at.
 */
export async function markUsedFromSales(db: Db, orgId: string): Promise<number> {
  const rows = await db`
    select c.id, c.status, c.member_id, s.runchise_sale_id as sale_id from reward_codes c
    join runchise_sales s on s.org_id = c.org_id and s.status = 'ok'
      and s.applied_promo_codes::text like '%' || c.code || '%'
      and s.sales_time >= c.created_at - interval '5 minutes'
    where c.org_id = ${orgId} and c.method = 'runchise_promo' and c.created_at > now() - interval '7 days'
      and c.status in ('issuing', 'open', 'expiring', 'expired', 'cancelled')`;
  let marked = 0;
  for (const row of rows) {
    if (row.status === "expired" || row.status === "cancelled") {
      const detail = { memberId: row.member_id, saleId: row.sale_id };
      await raiseProblem(db, { orgId, kind: "reward_used_after_release", ref: row.id, detail });
    } else if (await markUsed(db, orgId, row.id, row.sale_id)) marked++;
  }
  return marked;
}
