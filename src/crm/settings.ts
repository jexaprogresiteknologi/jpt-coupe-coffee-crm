/** The owner's settings. Secrets and switches stay in the server's environment, not here. */
import { z } from "zod";
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "./admin/audit";
import { EarnRule } from "./rules";

export const Settings = z.object({
  /** Null: no stamps are awarded. */
  earnRule: EarnRule.nullable(),
  dailyStampCap: z.number().int().positive().max(1000).nullable(),
  staffAdjustLimit: z.number().int().min(0).max(1000),
  codeLifetimeSeconds: z.number().int().min(60).max(3600),
  redeemMethod: z.enum(["counter", "runchise_promo"]),
});
export type Settings = z.infer<typeof Settings>;

export async function getSettings(db: Queryable, orgId: string): Promise<Settings> {
  const [r] = await db`
    select earn_rule, daily_stamp_cap, staff_adjust_limit, code_lifetime_seconds, redeem_method
    from settings where org_id = ${orgId}`;
  const rule = EarnRule.safeParse(r?.earn_rule);
  return {
    earnRule: rule.success ? rule.data : null,
    dailyStampCap: r?.daily_stamp_cap ?? null,
    staffAdjustLimit: r?.staff_adjust_limit ?? 5,
    codeLifetimeSeconds: r?.code_lifetime_seconds ?? 900,
    redeemMethod: r?.redeem_method ?? "counter",
  };
}

export async function saveSettings(db: Db, admin: AdminIdentity, next: Settings): Promise<void> {
  await db.begin(async (tx) => {
    const before = await getSettings(tx, admin.orgId);
    await tx`
      insert into settings (org_id) values (${admin.orgId}) on conflict (org_id) do nothing`;
    await tx`
      update settings set
        earn_rule = ${next.earnRule === null ? null : tx.json(next.earnRule)},
        daily_stamp_cap = ${next.dailyStampCap},
        staff_adjust_limit = ${next.staffAdjustLimit},
        code_lifetime_seconds = ${next.codeLifetimeSeconds},
        redeem_method = ${next.redeemMethod},
        updated_at = now()
      where org_id = ${admin.orgId}`;
    await writeAudit(tx, admin, { action: "settings.update", before, after: next });
  });
}
