import { runchiseEnabled } from "../runchise";
import { expireCodes } from "./expire-codes";
import { runchiseJobs } from "./runchise";
import type { Job } from "./scheduler";
import { purgeAuthData } from "./purge-auth-data";

/** Every job the worker runs. Later tasks add reconcile, send-messages. */
export const jobs: Job[] = [purgeAuthData, expireCodes, ...(runchiseEnabled() ? runchiseJobs : [])];
