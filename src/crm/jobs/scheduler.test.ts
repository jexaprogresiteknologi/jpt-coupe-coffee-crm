import { afterAll, describe, expect, it } from "vitest";
import { createScheduler, type Job } from "./scheduler";
import { purgeLoginCodes } from "./purge-login-codes";
import { appDb, createOrg } from "@/test/helpers";
import type { Logger } from "../log";

const db = appDb();
afterAll(() => db.end({ timeout: 5 }));

const quiet: Logger = { info() {}, warn() {}, error() {} };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("scheduler", () => {
  it("runs a job once and does not overlap it with itself", async () => {
    let active = 0;
    let maxActive = 0;
    let runs = 0;
    const job: Job = {
      name: `t-overlap-${Date.now()}`,
      everyMs: 1000,
      async run() {
        runs++;
        active++;
        maxActive = Math.max(maxActive, active);
        await sleep(150);
        active--;
      },
    };
    const s = createScheduler({ db, jobs: [job], log: quiet });
    const results = await Promise.all([s.runOnce(job.name), s.runOnce(job.name), s.runOnce(job.name)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(runs).toBe(1);
    expect(maxActive).toBe(1);
  });

  it("skips a job that another worker is running (advisory lock)", async () => {
    let runs = 0;
    const job: Job = { name: `t-lock-${Date.now()}`, everyMs: 1000, run: async () => void runs++ };
    const workerA = createScheduler({ db, jobs: [job], log: quiet });
    const workerB = createScheduler({ db: appDb(), jobs: [job], log: quiet });
    const slow: Job = {
      ...job,
      async run() {
        runs++;
        await sleep(300);
      },
    };
    const slowA = createScheduler({ db, jobs: [slow], log: quiet });
    const first = slowA.runOnce(slow.name);
    await sleep(100);
    expect(await workerB.runOnce(job.name)).toBe(false);
    expect(await first).toBe(true);
    expect(await workerA.runOnce(job.name)).toBe(true);
    expect(runs).toBe(2);
  });

  it("logs a failing job and keeps going", async () => {
    const errors: string[] = [];
    const log: Logger = { ...quiet, error: (m) => void errors.push(m) };
    const job: Job = {
      name: `t-fail-${Date.now()}`,
      everyMs: 1000,
      run: async () => {
        throw new Error("boom");
      },
    };
    const s = createScheduler({ db, jobs: [job], log });
    expect(await s.runOnce(job.name)).toBe(true);
    expect(errors).toEqual(["job failed"]);
  });
});

describe("purge-login-codes", () => {
  it("deletes sign-in codes older than a day and keeps recent ones", async () => {
    const org = await createOrg(db);
    await db`insert into login_codes (org_id, email, code_hash, purpose, expires_at, created_at) values
      (${org}, 'old@example.test', 'h', 'member', now(), now() - interval '2 days'),
      (${org}, 'new@example.test', 'h', 'member', now() + interval '10 minutes', now())`;
    await purgeLoginCodes.run({ db, log: quiet });
    const left = await db`select email from login_codes where org_id = ${org}`;
    expect(left.map((r) => r.email)).toEqual(["new@example.test"]);
  });
});
