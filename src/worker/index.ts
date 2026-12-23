/** Worker entry point: runs the scheduled jobs. Same image as the web app, different command. */
import { closeDb, db } from "@/db/client";
import { jobs as crmJobs } from "@/crm/jobs";
import { messageJobs } from "@/crm/jobs/messages";
import { createScheduler } from "@/crm/jobs/scheduler";
import { log } from "@/crm/log";
import { brand } from "@/lib/brand";

const jobs = [...crmJobs, ...messageJobs(brand)];

const scheduler = createScheduler({ db: db(), jobs, log });
scheduler.start();
log.info("worker started", { jobs: jobs.map((j) => j.name).join(",") });

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  log.info("worker stopping", { signal });
  await scheduler.stop();
  await closeDb();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
