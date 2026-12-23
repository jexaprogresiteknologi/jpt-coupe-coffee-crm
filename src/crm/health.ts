/**
 * Whether the system is doing its job: the database answers, the worker has run lately, and sales are
 * still arriving when Runchise is on. For an uptime monitor and for the failure alerts.
 */
import type { Db } from "@/db/client";
import { getOrgId } from "./org";

export const WORKER_STALE_MINUTES = 5;
export const SYNC_STALE_MINUTES = 10;

export type Health = {
  ok: boolean;
  database: boolean;
  /** Null before the first owner exists: there is nothing for the worker to record against. */
  worker: boolean | null;
  sync: "ok" | "stale" | "off";
};

export async function health(db: Db, options: { runchiseOn: boolean; now?: Date; orgId?: string | null }): Promise<Health> {
  const now = options.now ?? new Date();
  const off = { ok: false, database: false, worker: null, sync: "off" as const };
  try {
    await db`select 1`;
    const orgId = options.orgId === undefined ? await getOrgId(db) : options.orgId;
    if (!orgId) return { ok: true, database: true, worker: null, sync: "off" };
    const rows = await db`
      select job, last_success_at from sync_runs where org_id = ${orgId} and job in ('heartbeat', 'sync-sales')`;
    const fresh = (job: string, minutes: number) => {
      const at = rows.find((r) => r.job === job)?.last_success_at as Date | null | undefined;
      return Boolean(at) && now.getTime() - at!.getTime() <= minutes * 60_000;
    };
    const worker = fresh("heartbeat", WORKER_STALE_MINUTES);
    const sync = !options.runchiseOn ? "off" : fresh("sync-sales", SYNC_STALE_MINUTES) ? "ok" : "stale";
    return { ok: worker && sync !== "stale", database: true, worker, sync };
  } catch {
    return off;
  }
}
