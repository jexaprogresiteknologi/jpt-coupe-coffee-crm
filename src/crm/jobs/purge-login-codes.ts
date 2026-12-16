import type { Job } from "./scheduler";

/** Sign-in codes older than one day are deleted (docs/crm/02-data-model.md). */
export const purgeLoginCodes: Job = {
  name: "purge-login-codes",
  everyMs: 60 * 60_000,
  async run({ db, log }) {
    const rows = await db`delete from login_codes where created_at < now() - interval '1 day' returning id`;
    if (rows.length > 0) log.info("purged login codes", { count: rows.length });
  },
};
