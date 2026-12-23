import { afterAll, describe, expect, it } from "vitest";
import { appDb, createAdmin, createMember, createOrg } from "@/test/helpers";
import { earn } from "../ledger";
import { PLACEHOLDER_TIERS } from "../tiers";
import { saveTiers } from "../tiers/store";
import { collectMessages, sendDue } from "./queue";
import type { EmailMessage } from "./email";
import { sendSignInEmail } from "./sign-in";
import { unsubscribeEmail, unsubscribeToken } from "./unsubscribe";
import { syncRuns } from "../sync/runs";

const db = appDb();
afterAll(() => db.end());

const brand = { name: "Cafe", program: "Club", siteUrl: "https://example.test" };
const NOW = new Date();
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
/** 10:00 and 22:00 in Makassar (UTC+8), a day after now. */
const nextDay = (utcHour: number) => {
  const at = new Date(NOW.getTime() + 86_400_000);
  at.setUTCHours(utcHour, 0, 0, 0);
  return at;
};
const MORNING = nextDay(2);
const NIGHT = nextDay(14);

async function setup() {
  const orgId = await createOrg(db);
  await saveTiers(db, orgId, PLACEHOLDER_TIERS);
  const memberId = await createMember(db, orgId, { name: "Ada Lovelace" });
  return { orgId, memberId };
}
const sale = (orgId: string, memberId: string, id: string, total: number, at: Date) =>
  db`insert into runchise_sales (org_id, runchise_sale_id, status, member_id, sales_time, total_sales)
     values (${orgId}, ${id}, 'ok', ${memberId}, ${at}, ${total})`;
const queued = async (orgId: string) =>
  (await db`select template, status from messages where org_id = ${orgId} order by template`).map((r) => `${r.template}:${r.status}`);

function mailbox(accept = true) {
  const sent: EmailMessage[] = [];
  return { sent, send: async (m: EmailMessage) => (sent.push(m), accept) };
}

describe("account notices", () => {
  it("queues each cause once and sends outside quiet hours", async () => {
    const { orgId, memberId } = await setup();
    await earn(db, { orgId, memberId, saleRef: "a", stamps: 2 });
    await collectMessages(db, orgId, NOW);
    await collectMessages(db, orgId, NOW);
    expect(await queued(orgId)).toEqual(["stamps_added:queued", "welcome:queued"]);

    const box = mailbox();
    expect(await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: NIGHT })).toEqual({ sent: 0, failed: 0 });
    expect(await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING })).toEqual({ sent: 2, failed: 0 });
    expect(box.sent.map((m) => m.subject).sort()).toEqual(["2 stamps added · Cafe", "Welcome · Cafe"]);
    expect(await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING })).toEqual({ sent: 0, failed: 0 });
  });

  it("retries a refused email and gives up after five tries", async () => {
    const { orgId } = await setup();
    await collectMessages(db, orgId, NOW);
    const box = mailbox(false);
    expect(await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING })).toEqual({ sent: 0, failed: 1 });
    expect(await queued(orgId)).toEqual(["welcome:queued"]);
    await db`update messages set attempts = 4, send_after = ${NOW} where org_id = ${orgId}`;
    await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING });
    expect(await queued(orgId)).toEqual(["welcome:failed"]);
  });

  it("keeps to the daily allowance and drops stale notices", async () => {
    const { orgId } = await setup();
    await createMember(db, orgId);
    await collectMessages(db, orgId, NOW);
    const box = mailbox();
    expect((await sendDue(db, orgId, { send: box.send, brand, dailyCap: 1, now: MORNING })).sent).toBe(1);
    expect((await sendDue(db, orgId, { send: box.send, brand, dailyCap: 1, now: MORNING })).sent).toBe(0);
    await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: new Date(MORNING.getTime() + 3 * 86_400_000) });
    expect((await queued(orgId)).sort()).toEqual(["welcome:cancelled", "welcome:sent"]);
  });

  it("announces a new level, but not the one a member starts at", async () => {
    const { orgId, memberId } = await setup();
    await collectMessages(db, orgId, NOW);
    await sale(orgId, memberId, "s", 600_000, daysAgo(1));
    await collectMessages(db, orgId, NOW);
    expect(await queued(orgId)).toContain("level_up:queued");
  });

  it("warns of a level about to drop only with marketing consent, and stops when asked", async () => {
    const { orgId, memberId } = await setup();
    await sale(orgId, memberId, "old", 600_000, daysAgo(360));
    await collectMessages(db, orgId, NOW);
    expect(await queued(orgId)).toContain("level_dropping:queued");
    await db`update messages set status = 'cancelled' where org_id = ${orgId} and template = 'welcome'`;

    const box = mailbox();
    await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING });
    expect(box.sent).toEqual([]);

    await db`update members set marketing_email_ok = true where id = ${memberId}`;
    await db`update messages set status = 'queued' where org_id = ${orgId} and template = 'level_dropping'`;
    await sendDue(db, orgId, { send: box.send, brand, dailyCap: 60, now: MORNING });
    expect(box.sent[0].html).toContain(`/unsubscribe?m=${memberId}&amp;t=${unsubscribeToken(memberId)}`);

    expect(await unsubscribeEmail(db, memberId, "wrong")).toBe(false);
    expect(await unsubscribeEmail(db, memberId, unsubscribeToken(memberId))).toBe(true);
    const [m] = await db`select marketing_email_ok from members where id = ${memberId}`;
    expect(m.marketing_email_ok).toBe(false);
  });
});

describe("sign-in email record", () => {
  it("shows a failure when the provider refuses", async () => {
    const orgId = await createOrg(db);
    await createAdmin(db, orgId);
    // No mail setup in tests, so the send is refused.
    await sendSignInEmail(db, orgId, { to: "x@example.test", subject: "s", html: "h" });
    const [run] = await syncRuns(db, orgId);
    expect(run).toMatchObject({ job: "sign-in-email", lastSuccessAt: null });
    expect(run.lastError).not.toContain("example.test");
  });
});
