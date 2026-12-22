/** Jobs that use Runchise. Added to the worker only when it is switched on. */
import type { Db } from "@/db/client";
import { linkMember, unlinkedMembers } from "../members/link";
import { errorText, type Logger } from "../log";
import { getOrgId } from "../org";
import { connectRunchise, type Runchise } from "../runchise";
import { recheckVoids, syncSales } from "../sync/sales";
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
      const runchise = orgId && (await connectRunchise(db, orgId));
      if (orgId && runchise) await run({ db, log, orgId, runchise });
    },
  };
}

export const runchiseJobs: Job[] = [
  runchiseJob("sync-sales", 60_000, async ({ db, orgId, runchise }) => {
    await syncSales(db, runchise, orgId);
  }),
  runchiseJob("recheck-voids", 15 * 60_000, async ({ db, orgId, runchise }) => {
    await recheckVoids(db, runchise, orgId);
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
