/** Reads and writes the owner's earn rule. There is no admin screen yet (task E-03). */
import type { Db } from "@/db/client";
import type { EarnRule } from "./index";

export async function getEarnSettings(db: Db, orgId: string) {
  const [row] = await db`select earn_rule, daily_stamp_cap from settings where org_id = ${orgId}`;
  return { rule: (row?.earn_rule ?? null) as EarnRule | null, dailyCap: (row?.daily_stamp_cap ?? null) as number | null };
}

export async function setEarnSettings(db: Db, orgId: string, rule: EarnRule | null, dailyCap: number | null) {
  await db`
    insert into settings (org_id, earn_rule, daily_stamp_cap)
    values (${orgId}, ${rule === null ? null : db.json(rule)}, ${dailyCap})
    on conflict (org_id) do update
      set earn_rule = excluded.earn_rule, daily_stamp_cap = excluded.daily_stamp_cap, updated_at = now()`;
}
