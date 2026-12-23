/** The worker's sign of life, and the failure alerts. */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { findFaults, sendAlerts } from "../alerts";
import { sendEmail } from "../messaging/email";
import { getOrgId } from "../org";
import { runchiseEnabled } from "../runchise";
import { recordRun } from "../sync/runs";
import type { Job } from "./scheduler";

export const heartbeatFile = () => path.join(tmpdir(), "crm-worker-heartbeat");

export const heartbeat: Job = {
  name: "heartbeat",
  everyMs: 60_000,
  async run({ db }) {
    // The file is for the container's health check; the row is for /api/health.
    writeFileSync(heartbeatFile(), new Date().toISOString());
    const orgId = await getOrgId(db);
    if (orgId) await recordRun(db, orgId, "heartbeat", async () => {});
  },
};

export const alerts: Job = {
  name: "alerts",
  everyMs: 5 * 60_000,
  async run({ db }) {
    const to = process.env.ALERT_EMAIL;
    const orgId = await getOrgId(db);
    if (!to || !orgId) return;
    const faults = await findFaults(db, orgId, { runchiseOn: runchiseEnabled(), backupDir: process.env.BACKUP_STATUS_DIR });
    await sendAlerts(db, orgId, faults, { to, send: sendEmail });
  },
};
