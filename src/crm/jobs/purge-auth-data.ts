import type { Job } from "./scheduler";

/**
 * Housekeeping for sign-in data: login codes older than a day (docs/crm/02-data-model.md), rate-limit
 * hits older than a day and sessions that expired more than a day ago.
 */
export const purgeAuthData: Job = {
  name: "purge-auth-data",
  everyMs: 60 * 60_000,
  async run({ db, log }) {
    const codes = await db`delete from login_codes where created_at < now() - interval '1 day' returning id`;
    const hits = await db`delete from rate_limit_hits where hit_at < now() - interval '1 day' returning 1 as x`;
    const sessions = await db`delete from sessions where expires_at < now() - interval '1 day' returning 1 as x`;
    if (codes.length + hits.length + sessions.length > 0) {
      log.info("purged auth data", { codes: codes.length, rateLimitHits: hits.length, sessions: sessions.length });
    }
  },
};
