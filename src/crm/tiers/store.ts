import type { Queryable } from "@/db/client";
import { PLACEHOLDER_TIERS, Tiers, type Tier } from ".";

/** The owner's levels, or the placeholders while none are saved. */
export async function getTiers(db: Queryable, orgId: string): Promise<Tier[]> {
  const [row] = await db`select tiers from settings where org_id = ${orgId}`;
  const saved = Tiers.safeParse(row?.tiers);
  return saved.success ? saved.data : PLACEHOLDER_TIERS;
}

export async function saveTiers(db: Queryable, orgId: string, tiers: Tier[]): Promise<void> {
  await db`
    insert into settings (org_id, tiers) values (${orgId}, ${db.json(tiers)})
    on conflict (org_id) do update set tiers = excluded.tiers, updated_at = now()`;
}
