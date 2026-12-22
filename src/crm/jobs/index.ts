import { runchiseEnabled } from "../runchise";
import { runchiseJobs } from "./runchise";
import type { Job } from "./scheduler";
import { purgeAuthData } from "./purge-auth-data";

/** Every job the worker runs. Later tasks add expire-codes, reconcile, send-messages. */
export const jobs: Job[] = [purgeAuthData, ...(runchiseEnabled() ? runchiseJobs : [])];
