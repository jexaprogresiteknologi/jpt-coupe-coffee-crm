import type { Job } from "./scheduler";
import { purgeLoginCodes } from "./purge-login-codes";

/** Every job the worker runs. Later tasks add sync-sales, expire-codes, reconcile, send-messages. */
export const jobs: Job[] = [purgeLoginCodes];
