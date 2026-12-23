/**
 * Emails the person who looks after the system when something has stopped. The same fault is mailed at
 * most once in six hours. A stopped worker cannot mail: an uptime monitor on /api/health covers that.
 */
import { statSync } from "node:fs";
import path from "node:path";
import type { Db } from "@/db/client";
import { health } from "./health";
import type { EmailMessage } from "./messaging/email";

const REPEAT_HOURS = 6;
/** Backups run daily; this allows for a slow one. */
const BACKUP_STALE_HOURS = 26;
export const BACKUP_MARKER = ".last-success";

export type Fault = { key: "sync" | "sign-in-email" | "backup"; text: string };

export async function findFaults(
  db: Db,
  orgId: string,
  options: { runchiseOn: boolean; backupDir?: string; now?: Date },
): Promise<Fault[]> {
  const now = options.now ?? new Date();
  const faults: Fault[] = [];
  const state = await health(db, { runchiseOn: options.runchiseOn, now, orgId });
  if (state.sync === "stale") faults.push({ key: "sync", text: "Sales have not been read from Runchise for over 10 minutes." });

  const [mail] = await db`
    select last_success_at, last_error_at from sync_runs where org_id = ${orgId} and job = 'sign-in-email'`;
  const failedAt = mail?.last_error_at as Date | null | undefined;
  if (failedAt && (!mail.last_success_at || failedAt > mail.last_success_at) && now.getTime() - failedAt.getTime() < 3_600_000) {
    faults.push({ key: "sign-in-email", text: "Sign-in emails are failing." });
  }

  if (options.backupDir) {
    let written: number | null = null;
    try {
      written = statSync(path.join(options.backupDir, BACKUP_MARKER)).mtimeMs;
    } catch {
      // No marker: no backup has ever finished.
    }
    if (written === null || now.getTime() - written > BACKUP_STALE_HOURS * 3_600_000) {
      faults.push({ key: "backup", text: "There is no recent database backup." });
    }
  }
  return faults;
}

export async function sendAlerts(
  db: Db,
  orgId: string,
  faults: Fault[],
  options: { to: string; send: (message: EmailMessage) => Promise<boolean>; now?: Date },
): Promise<number> {
  const now = options.now ?? new Date();
  let sent = 0;
  for (const fault of faults) {
    const name = `alert:${fault.key}`;
    const [last] = await db`select last_id from sync_cursors where org_id = ${orgId} and name = ${name}`;
    if (last && now.getTime() - Date.parse(last.last_id) < REPEAT_HOURS * 3_600_000) continue;
    const accepted = await options.send({ to: options.to, subject: `CRM alert: ${fault.text}`, html: `<p>${fault.text}</p>` });
    if (!accepted) continue;
    sent++;
    await db`
      insert into sync_cursors (org_id, name, last_id) values (${orgId}, ${name}, ${now.toISOString()})
      on conflict (org_id, name) do update set last_id = excluded.last_id, updated_at = now()`;
  }
  return sent;
}
