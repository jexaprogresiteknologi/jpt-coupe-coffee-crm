import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { appDb, createOrg } from "@/test/helpers";
import { BACKUP_MARKER, findFaults, sendAlerts } from "./alerts";
import { health } from "./health";
import type { EmailMessage } from "./messaging/email";
import { recordRun } from "./sync/runs";

const db = appDb();
const dir = mkdtempSync(path.join(tmpdir(), "crm-backup-test-"));
afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await db.end();
});

const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

describe("health", () => {
  it("is well only while the worker runs and sales arrive", async () => {
    const orgId = await createOrg(db);
    expect(await health(db, { orgId, runchiseOn: false })).toMatchObject({ ok: false, worker: false, sync: "off" });
    await recordRun(db, orgId, "heartbeat", async () => {});
    expect(await health(db, { orgId, runchiseOn: false })).toMatchObject({ ok: true, database: true, worker: true });
    expect(await health(db, { orgId, runchiseOn: true })).toMatchObject({ ok: false, sync: "stale" });
    await recordRun(db, orgId, "sync-sales", async () => {});
    expect(await health(db, { orgId, runchiseOn: true })).toMatchObject({ ok: true, sync: "ok" });
    expect(await health(db, { orgId, runchiseOn: true, now: later(11) })).toMatchObject({ ok: false, worker: false, sync: "stale" });
  });
});

describe("alerts", () => {
  it("reports stopped sync, failed sign-in email and missing backups", async () => {
    const orgId = await createOrg(db);
    await recordRun(db, orgId, "sign-in-email", async () => {
      throw new Error("refused");
    }).catch(() => {});
    const keys = async (now = new Date()) =>
      (await findFaults(db, orgId, { runchiseOn: true, backupDir: dir, now })).map((f) => f.key);
    expect(await keys()).toEqual(["sync", "sign-in-email", "backup"]);

    const marker = path.join(dir, BACKUP_MARKER);
    writeFileSync(marker, "");
    await recordRun(db, orgId, "sync-sales", async () => {});
    await recordRun(db, orgId, "sign-in-email", async () => {});
    expect(await keys()).toEqual([]);
    const old = new Date(Date.now() - 27 * 3_600_000);
    utimesSync(marker, old, old);
    expect(await keys()).toEqual(["backup"]);
  });

  it("mails a fault once in six hours, and again if the mail was refused", async () => {
    const orgId = await createOrg(db);
    const sent: EmailMessage[] = [];
    let accept = false;
    const options = { to: "ops@example.test", send: async (m: EmailMessage) => (accept ? (sent.push(m), true) : false) };
    const faults = [{ key: "sync" as const, text: "Sales stopped." }];
    expect(await sendAlerts(db, orgId, faults, options)).toBe(0);
    accept = true;
    expect(await sendAlerts(db, orgId, faults, options)).toBe(1);
    expect(await sendAlerts(db, orgId, faults, options)).toBe(0);
    expect(await sendAlerts(db, orgId, faults, { ...options, now: later(361) })).toBe(1);
    expect(sent[0].subject).toBe("CRM alert: Sales stopped.");
  });
});
