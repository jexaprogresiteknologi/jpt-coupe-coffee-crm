/**
 * Account notices (docs/crm/06-messaging.md). `collectMessages` reads what happened and queues one row
 * per cause; the unique key on `messages` means running it again adds nothing. `sendDue` sends them,
 * outside quiet hours.
 */
import type { Db, Queryable } from "@/db/client";
import { memberRows } from "../admin/members";
import { balance } from "../ledger";
import { errorText, log } from "../log";
import { listRewards } from "../rewards/catalog";
import { standing, TIER_IDS, TIER_NAMES, type TierId } from "../tiers";
import { getTiers } from "../tiers/store";
import type { EmailMessage } from "./email";
import type { Brand } from "./templates/login-code";
import { notices } from "./templates/notices";
import { unsubscribeToken } from "./unsubscribe";

export const QUIET_FROM_HOUR = 21;
export const QUIET_UNTIL_HOUR = 8;
export const MAX_SEND_ATTEMPTS = 5;
/** A notice that could not go out for this long is no longer news. */
const STALE_HOURS = 48;
/** Stamps wait a little, so one visit's bills arrive as one email. */
const STAMPS_DELAY_MINUTES = 30;
/** How far ahead a level drop is warned. */
const DROP_WARNING_DAYS = 14;
/** Marketing: sent only with consent, and carries a link to stop it. */
const MARKETING = new Set(["level_dropping"]);

const hoursBefore = (at: Date, hours: number) => new Date(at.getTime() - hours * 3_600_000);

async function timezoneOf(db: Queryable, orgId: string): Promise<string> {
  const [r] = await db`select timezone from settings where org_id = ${orgId}`;
  return r?.timezone ?? "Asia/Makassar";
}

async function queue(
  db: Queryable,
  m: { orgId: string; memberId: string; template: string; key: string; payload?: Record<string, unknown>; at: Date },
) {
  await db`
    insert into messages (org_id, member_id, channel, template, dedupe_key, payload, send_after, created_at)
    values (${m.orgId}, ${m.memberId}, 'email', ${m.template}, ${m.key}, ${db.json((m.payload ?? {}) as never)}, ${m.at}, ${m.at})
    on conflict (member_id, template, dedupe_key) do nothing`;
}

export async function collectMessages(db: Db, orgId: string, now = new Date()): Promise<void> {
  const timezone = await timezoneOf(db, orgId);
  const since = hoursBefore(now, 24);

  await db`
    insert into messages (org_id, member_id, channel, template, dedupe_key, send_after, created_at)
    select org_id, id, 'email', 'welcome', 'welcome', ${now}, ${now} from members
    where org_id = ${orgId} and status = 'active' and created_at >= ${since}
    on conflict (member_id, template, dedupe_key) do nothing`;

  const earned = await db`
    select distinct member_id, to_char(created_at at time zone ${timezone}, 'YYYY-MM-DD') as day
    from stamp_ledger where org_id = ${orgId} and kind = 'earn' and created_at >= ${since}`;
  for (const e of earned) {
    const at = new Date(now.getTime() + STAMPS_DELAY_MINUTES * 60_000);
    await queue(db, { orgId, memberId: e.member_id, template: "stamps_added", key: e.day, payload: { day: e.day }, at });
  }

  const closed = await db`
    select c.id, c.member_id, c.status, c.stamp_cost, r.name from reward_codes c join rewards r on r.id = c.reward_id
    where c.org_id = ${orgId} and c.status in ('redeemed', 'expired') and c.closed_at >= ${since}`;
  for (const code of closed) {
    await queue(db, {
      orgId,
      memberId: code.member_id,
      template: code.status === "redeemed" ? "reward_used" : "code_expired",
      key: code.id,
      payload: { reward: code.name, stamps: code.stamp_cost },
      at: now,
    });
  }

  await collectLevels(db, orgId, now);
}

async function collectLevels(db: Db, orgId: string, now: Date) {
  const tiers = await getTiers(db, orgId);
  const rank = (id: TierId) => TIER_IDS.indexOf(id);
  const [current, later, stored] = await Promise.all([
    memberRows(db, orgId, { now }),
    // The same purchases, with the window moved on: what each level becomes without another visit.
    memberRows(db, orgId, { now: new Date(now.getTime() + DROP_WARNING_DAYS * 86_400_000) }),
    db`select member_id, tier from member_levels where org_id = ${orgId}`,
  ]);
  const before = new Map(stored.map((r) => [r.member_id as string, r.tier as TierId]));
  const soon = new Map(later.map((m) => [m.id, standing(m.spend, tiers).tier.id]));
  const day = now.toISOString().slice(0, 10);

  for (const member of current) {
    if (member.status !== "active") continue;
    const tier = standing(member.spend, tiers).tier.id;
    const was = before.get(member.id);
    if (was !== tier) {
      // Nothing is announced the first time a member is seen.
      if (was && rank(tier) > rank(was)) {
        await queue(db, { orgId, memberId: member.id, template: "level_up", key: `${tier}:${day}`, payload: { level: tier }, at: now });
      }
      await db`
        insert into member_levels (org_id, member_id, tier, changed_at) values (${orgId}, ${member.id}, ${tier}, ${now})
        on conflict (org_id, member_id) do update set tier = excluded.tier, changed_at = excluded.changed_at`;
    }
    const next = soon.get(member.id)!;
    if (rank(next) < rank(tier)) {
      const month = day.slice(0, 7);
      await queue(db, {
        orgId,
        memberId: member.id,
        template: "level_dropping",
        key: `${tier}:${month}`,
        payload: { level: tier, lower: next },
        at: now,
      });
    }
  }
}

export type Sender = (message: EmailMessage) => Promise<boolean>;

/** Null when there is nothing true left to say. */
async function render(
  db: Db,
  orgId: string,
  brand: Brand,
  row: { member_id: string; template: string; payload: Record<string, unknown> },
  name: string,
): Promise<{ subject: string; html: string } | null> {
  const p = row.payload as { day?: string; reward?: string; stamps?: number; level?: TierId; lower?: TierId };
  switch (row.template) {
    case "welcome":
      return notices.welcome(brand, { firstName: name.split(/\s+/)[0] });
    case "stamps_added": {
      const timezone = await timezoneOf(db, orgId);
      const [r] = await db`
        select coalesce(sum(delta), 0)::int as added from stamp_ledger
        where org_id = ${orgId} and member_id = ${row.member_id} and kind in ('earn', 'reverse')
          and to_char(created_at at time zone ${timezone}, 'YYYY-MM-DD') = ${p.day!}`;
      if (r.added <= 0) return null;
      const stamps = await balance(db, { orgId, memberId: row.member_id });
      const rewards = await listRewards(db, orgId, { activeOnly: true });
      const best = rewards.filter((x) => x.stampCost <= stamps).at(-1);
      return notices.stampsAdded(brand, { added: r.added, balance: stamps, reward: best?.name ?? null });
    }
    case "reward_used":
      return notices.rewardUsed(brand, { reward: p.reward!, stamps: p.stamps! });
    case "code_expired":
      return notices.codeExpired(brand, { reward: p.reward!, stamps: p.stamps! });
    case "level_up":
      return notices.levelUp(brand, { level: TIER_NAMES[p.level!] });
    case "level_dropping":
      return notices.levelDropping(brand, {
        level: TIER_NAMES[p.level!],
        lower: TIER_NAMES[p.lower!],
        unsubscribeUrl: `${brand.siteUrl}/unsubscribe?m=${row.member_id}&t=${unsubscribeToken(row.member_id)}`,
      });
    default:
      return null;
  }
}

/**
 * Sends what is due. `dailyCap` keeps notices from using up the provider's allowance that sign-in
 * codes need. Returns how many went out and how many the provider refused.
 */
export async function sendDue(
  db: Db,
  orgId: string,
  options: { send: Sender; brand: Brand; dailyCap: number; now?: Date; limit?: number },
): Promise<{ sent: number; failed: number }> {
  const now = options.now ?? new Date();
  const timezone = await timezoneOf(db, orgId);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(now));
  const result = { sent: 0, failed: 0 };
  if (hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR) return result;

  await db`
    update messages set status = 'cancelled', error = 'too old to send'
    where org_id = ${orgId} and status = 'queued' and created_at < ${hoursBefore(now, STALE_HOURS)}`;
  const [used] = await db`
    select count(*)::int as n from messages where org_id = ${orgId} and sent_at >= ${hoursBefore(now, 24)}`;
  const room = Math.min(options.limit ?? 20, options.dailyCap - used.n);
  if (room <= 0) return result;

  const due = await db`
    select q.id, q.member_id, q.template, q.payload, q.attempts, m.name, m.email, m.status, m.marketing_email_ok
    from messages q join members m on m.id = q.member_id
    where q.org_id = ${orgId} and q.channel = 'email' and q.status = 'queued' and q.send_after <= ${now}
    order by q.send_after limit ${room}`;

  for (const row of due) {
    const allowed = row.status === "active" && (!MARKETING.has(row.template) || row.marketing_email_ok);
    const email = allowed
      ? await render(db, orgId, options.brand, row as never, row.name)
      : null;
    if (!email) {
      await db`update messages set status = 'cancelled' where id = ${row.id}`;
      continue;
    }
    let ok = false;
    try {
      ok = await options.send({ to: row.email, ...email });
    } catch (err) {
      log.warn("notice not sent", { member: row.member_id, error: errorText(err) });
    }
    if (ok) {
      result.sent++;
      await db`update messages set status = 'sent', sent_at = ${now}, attempts = attempts + 1 where id = ${row.id}`;
    } else {
      result.failed++;
      const attempts = row.attempts + 1;
      const retry = new Date(now.getTime() + 5 * 2 ** attempts * 60_000);
      await db`
        update messages set attempts = ${attempts}, send_after = ${retry},
          status = ${attempts >= MAX_SEND_ATTEMPTS ? "failed" : "queued"}, error = 'the provider did not accept it'
        where id = ${row.id}`;
    }
  }
  return result;
}
