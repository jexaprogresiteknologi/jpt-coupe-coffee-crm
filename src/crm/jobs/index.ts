import { runchiseEnabled } from "../runchise";
import { expireCodes } from "./expire-codes";
import { alerts, heartbeat } from "./monitor";
import { runchiseJobs } from "./runchise";
import type { Job } from "./scheduler";
import { purgeAuthData } from "./purge-auth-data";

/** Every job the worker runs. The worker adds the message jobs (they need the brand). */
export const jobs: Job[] = [heartbeat, alerts, purgeAuthData, expireCodes, ...(runchiseEnabled() ? runchiseJobs : [])];
