import type { Job } from "./scheduler";
import { purgeAuthData } from "./purge-auth-data";

/** Every job the worker runs. Later tasks add sync-sales, expire-codes, reconcile, send-messages. */
export const jobs: Job[] = [purgeAuthData];
