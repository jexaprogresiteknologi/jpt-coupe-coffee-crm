/** Records each job's last run, success and failure (`sync_runs`). Error texts carry no personal data:
 * Runchise errors name only the method, path and status. */
import type { Queryable } from "@/db/client";
import { errorText } from "../log";

export async function recordRun(db: Queryable, orgId: string, job: string, run: () => Promise<void>): Promise<void> {
  await db`
    insert into sync_runs (org_id, job, last_started_at) values (${orgId}, ${job}, now())
    on conflict (org_id, job) do update set last_started_at = now()`;
  try {
    await run();
  } catch (err) {
    await db`update sync_runs set last_error_at = now(), last_error = ${errorText(err).slice(0, 300)}
             where org_id = ${orgId} and job = ${job}`;
    throw err;
  }
  await db`update sync_runs set last_success_at = now() where org_id = ${orgId} and job = ${job}`;
}

export type SyncRun = {
  job: string;
  lastStartedAt: Date;
  lastSuccessAt: Date | null;
  lastErrorAt: Date | null;
  lastError: string | null;
};

export async function syncRuns(db: Queryable, orgId: string): Promise<SyncRun[]> {
  const rows = await db`select * from sync_runs where org_id = ${orgId} order by job`;
  return rows.map((r) => ({
    job: r.job,
    lastStartedAt: r.last_started_at,
    lastSuccessAt: r.last_success_at,
    lastErrorAt: r.last_error_at,
    lastError: r.last_error,
  }));
}
