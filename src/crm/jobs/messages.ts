/** Queues and sends account notices. The worker passes in the brand: this folder names no client. */
import { errorText, log } from "../log";
import { sendEmail } from "../messaging/email";
import { collectMessages, sendDue } from "../messaging/queue";
import type { Brand } from "../messaging/templates/login-code";
import { getOrgId } from "../org";
import { recordRun } from "../sync/runs";
import type { Job } from "./scheduler";

/** Leaves room for sign-in codes within the provider's daily allowance. */
const DEFAULT_DAILY_CAP = 60;

export function messageJobs(brand: Brand, env: Record<string, string | undefined> = process.env): Job[] {
  const cap = Number(env.NOTICE_EMAILS_PER_DAY);
  const dailyCap = Number.isInteger(cap) && cap >= 0 ? cap : DEFAULT_DAILY_CAP;
  return [
    {
      name: "collect-messages",
      everyMs: 10 * 60_000,
      async run({ db }) {
        const orgId = await getOrgId(db);
        if (orgId) await collectMessages(db, orgId);
      },
    },
    {
      name: "send-messages",
      everyMs: 60_000,
      async run({ db }) {
        const orgId = await getOrgId(db);
        if (!orgId) return;
        // Without a mail setup they stay queued, and go stale rather than arrive weeks late.
        if (!env.RESEND_API_KEY || !env.RESEND_FROM) return;
        await recordRun(db, orgId, "send-messages", async () => {
          const { failed } = await sendDue(db, orgId, { send: sendEmail, brand, dailyCap });
          if (failed > 0) throw new Error(`${failed} email(s) not accepted by the provider`);
        }).catch((err) => log.warn("notices not all sent", { error: errorText(err) }));
      },
    },
  ];
}
