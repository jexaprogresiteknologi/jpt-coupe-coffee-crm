import { runchiseEnabled } from "../runchise";
import { expireCodes } from "./expire-codes";
import { runchiseJobs } from "./runchise";
import type { Job } from "./scheduler";
import { purgeAuthData } from "./purge-auth-data";

/** Every job the worker runs. The worker adds the message jobs (they need the brand). */
export const jobs: Job[] = [purgeAuthData, expireCodes, ...(runchiseEnabled() ? runchiseJobs : [])];
