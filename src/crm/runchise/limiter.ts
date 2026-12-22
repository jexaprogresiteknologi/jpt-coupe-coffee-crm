/**
 * Runchise allows 60 requests a minute per API key. Calls are spaced 1.2 s apart (50 a minute), which
 * leaves room for manual checks. Spacing, not bursts, so no minute can ever exceed the budget.
 */
import type { Db } from "@/db/client";

export const MIN_INTERVAL_MS = 1200;

export type Limiter = { acquire(): Promise<void> };

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** For one process only: tests and the command-line check. */
export function spacedLimiter(
  options: { intervalMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void> } = {},
): Limiter {
  const { intervalMs = MIN_INTERVAL_MS, now = Date.now, sleep: wait = sleep } = options;
  let nextAt = 0;
  return {
    async acquire() {
      const current = now();
      const slot = Math.max(current, nextAt);
      nextAt = slot + intervalMs;
      if (slot > current) await wait(slot - current);
    },
  };
}

/** Shared through the database: web and worker are separate processes using the same key. */
export function databaseLimiter(db: Db, orgId: string, intervalMs = MIN_INTERVAL_MS): Limiter {
  const seconds = intervalMs / 1000;
  return {
    async acquire() {
      const [row] = await db`
        insert into rate_slots (org_id, key, next_at)
        values (${orgId}, 'runchise', now() + make_interval(secs => ${seconds}))
        on conflict (org_id, key) do update
          set next_at = greatest(rate_slots.next_at, now()) + make_interval(secs => ${seconds})
        returning greatest(0, extract(epoch from (next_at - make_interval(secs => ${seconds}) - now())) * 1000)::int as wait_ms`;
      if (row.wait_ms > 0) await sleep(row.wait_ms);
    },
  };
}
