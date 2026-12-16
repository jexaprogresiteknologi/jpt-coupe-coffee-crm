/**
 * Interval scheduler for the worker (ADR 0003).
 *
 * - A job never overlaps itself in this process.
 * - Before each run it takes a session advisory lock named after the job, so a second worker skips
 *   a job that is running elsewhere.
 * - A failing job is logged and tried again at the next tick.
 */
import type { Db } from "@/db/client";
import { errorText, type Logger } from "../log";

export type Job = {
  name: string;
  everyMs: number;
  run: (ctx: { db: Db; log: Logger }) => Promise<void>;
};

export type Scheduler = {
  start(): void;
  /** Stops scheduling and waits for runs in progress. */
  stop(): Promise<void>;
  /** Runs a job once now, applying the lock. Resolves false if another worker holds the lock. */
  runOnce(name: string): Promise<boolean>;
};

export function createScheduler(options: { db: Db; jobs: Job[]; log: Logger }): Scheduler {
  const { db, jobs, log } = options;
  const timers = new Map<string, NodeJS.Timeout>();
  const running = new Map<string, Promise<unknown>>();
  let stopped = true;

  async function execute(job: Job): Promise<boolean> {
    if (running.has(job.name)) return false;
    const attempt = (async () => {
      const conn = await db.reserve();
      try {
        const [row] = await conn`select pg_try_advisory_lock(hashtext(${"job:" + job.name})) as locked`;
        if (!row.locked) return false;
        const started = Date.now();
        try {
          await job.run({ db, log });
          log.info("job done", { job: job.name, ms: Date.now() - started });
        } catch (err) {
          log.error("job failed", { job: job.name, error: errorText(err) });
        } finally {
          await conn`select pg_advisory_unlock(hashtext(${"job:" + job.name}))`.catch(() => {});
        }
        return true;
      } finally {
        conn.release();
      }
    })();
    running.set(job.name, attempt);
    try {
      return await attempt;
    } finally {
      running.delete(job.name);
    }
  }

  function schedule(job: Job, delayMs: number) {
    if (stopped) return;
    timers.set(
      job.name,
      setTimeout(async () => {
        await execute(job).catch((err) => log.error("scheduler error", { job: job.name, error: errorText(err) }));
        schedule(job, job.everyMs);
      }, delayMs),
    );
  }

  return {
    start() {
      stopped = false;
      // First run shortly after start, then every `everyMs` after each run finishes.
      for (const job of jobs) schedule(job, 1000);
    },
    async stop() {
      stopped = true;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      await Promise.allSettled([...running.values()]);
    },
    async runOnce(name) {
      const job = jobs.find((j) => j.name === name);
      if (!job) throw new Error(`Unknown job: ${name}`);
      return execute(job);
    },
  };
}
