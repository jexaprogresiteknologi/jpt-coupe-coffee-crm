/** Jobs that use Runchise. Added to the worker only when it is switched on. */
import type { Db } from "@/db/client";
import { linkMember, unlinkedMembers } from "../members/link";
import { pushCustomers } from "../members/push";
import { errorText, type Logger } from "../log";
import { getOrgId } from "../org";
import { markUsedFromSales } from "../rewards/pos";
import { connectRunchise, syncMode, type Runchise } from "../runchise";
import { recordRun } from "../sync/runs";
import { checkTotals, recheckRecent, recheckVoids, syncByMember, syncSales } from "../sync/sales";
import type { Job } from "./scheduler";

function runchiseJob(
  name: string,
  everyMs: number,
  run: (ctx: { db: Db; log: Logger; orgId: string; runchise: Runchise }) => Promise<void>,
): Job {
  return {
    name,
    everyMs,
    async run({ db, log }) {
      const orgId = await getOrgId(db);
      if (!orgId) return;
      await recordRun(db, orgId, name, async () => {
        const runchise = await connectRunchise(db, orgId);
        if (!runchise) throw new Error("Runchise is switched on but not fully configured (location id)");
        await run({ db, log, orgId, runchise });
      });
    },
  };
}

export const runchiseJobs: Job[] = [
  // A backup run takes about 30 s, so a 30 s pause gives about 25 members a minute (ADR 0006).
  runchiseJob("sync-sales", syncMode() === "by_member" ? 30_000 : 60_000, async ({ db, orgId, runchise }) => {
    const sync = syncMode() === "by_member" ? syncByMember : syncSales;
    await sync(db, runchise, orgId);
    await markUsedFromSales(db, orgId);
  }),
  runchiseJob("recheck-voids", 15 * 60_000, async ({ db, orgId, runchise }) => {
    await recheckVoids(db, runchise, orgId);
  }),
  // Refunds made after the two-day window. The by-member backup already reads 7 days.
  runchiseJob("recheck-recent", 6 * 3_600_000, async ({ db, orgId, runchise }) => {
    if (syncMode() === "by_sale") await recheckRecent(db, runchise, orgId);
  }),
  // By-member reads only members' sales, so counts can't be compared there.
  runchiseJob("check-totals", 3_600_000, async ({ db, orgId, runchise }) => {
    if (syncMode() === "by_sale") await checkTotals(db, runchise, orgId);
  }),
  // Off unless asked for: it overwrites name, email and phone on the POS customer.
  runchiseJob("push-customers", 5 * 60_000, async ({ db, orgId, runchise }) => {
    if (process.env.RUNCHISE_PUSH_CUSTOMERS !== "true") return;
    await pushCustomers(db, runchise, orgId, { showLevel: process.env.RUNCHISE_SHOW_LEVEL === "true" });
  }),
  runchiseJob("link-members", 2 * 60_000, async ({ db, log, orgId, runchise }) => {
    for (const memberId of await unlinkedMembers(db, orgId)) {
      try {
        await linkMember(db, runchise, { orgId, memberId });
      } catch (err) {
        log.warn("member link failed", { member: memberId, error: errorText(err) });
      }
    }
  }),
];
