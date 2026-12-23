/** The rewards members can buy with stamps. Owners edit them; nothing is ever deleted, only switched off. */
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";

export type Reward = {
  id: string;
  name: string;
  stampCost: number;
  runchisePromoId: number | null;
  active: boolean;
};
export type RewardInput = Omit<Reward, "id"> & { id?: string };

/** Stamps on a card while no reward exists yet. */
export const DEFAULT_CARD_SIZE = 10;

export async function listRewards(db: Queryable, orgId: string, opts: { activeOnly?: boolean } = {}): Promise<Reward[]> {
  const rows = await db`
    select id, name, stamp_cost, runchise_promo_id::text as promo, active from rewards
    where org_id = ${orgId} ${opts.activeOnly ? db`and active` : db``}
    order by stamp_cost, name`;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    stampCost: r.stamp_cost,
    runchisePromoId: r.promo === null ? null : Number(r.promo),
    active: r.active,
  }));
}

/** A card is full when it buys the cheapest reward. */
export async function cardSize(db: Queryable, orgId: string): Promise<number> {
  const [row] = await db`select min(stamp_cost)::int as size from rewards where org_id = ${orgId} and active`;
  return (row?.size as number | null) ?? DEFAULT_CARD_SIZE;
}

/** Creates a reward, or changes the one with `id`. Returns null when that id is not this org's. */
export async function saveReward(db: Db, admin: AdminIdentity, input: RewardInput): Promise<string | null> {
  const { id, ...fields } = input;
  return db.begin(async (tx) => {
    let before: Reward | undefined;
    if (id) {
      before = (await listRewards(tx, admin.orgId)).find((r) => r.id === id);
      if (!before) return null;
    }
    const [row] = id
      ? await tx`
          update rewards set name = ${fields.name}, stamp_cost = ${fields.stampCost},
            runchise_promo_id = ${fields.runchisePromoId}, active = ${fields.active}, updated_at = now()
          where org_id = ${admin.orgId} and id = ${id} returning id`
      : await tx`
          insert into rewards (org_id, name, stamp_cost, runchise_promo_id, active)
          values (${admin.orgId}, ${fields.name}, ${fields.stampCost}, ${fields.runchisePromoId}, ${fields.active})
          returning id`;
    await writeAudit(tx, admin, {
      action: id ? "reward.update" : "reward.create",
      targetType: "reward",
      targetId: row.id,
      before,
      after: fields,
    });
    return row.id as string;
  });
}
