/**
 * Reward codes (docs/crm/03-runchise-integration.md, "Rewards and codes"). Opening a code holds the
 * stamps; using it redeems them; cancelling or running out of time releases them.
 *
 * Two methods, fixed per code when it is opened:
 * - `counter`: the cashier enters the code on the CRM counter page.
 * - `runchise_promo`: the code is created as a POS promo code and entered in Runchise. Stamps are never
 *   released while that code may still work there.
 *
 * Every change locks the member's row first, then the code's.
 */
import { randomInt } from "node:crypto";
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "../admin/audit";
import { balance, hold, redeem, release } from "../ledger";
import { errorText, log } from "../log";

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PREFIX = "RG-";

export function newCode(): string {
  return PREFIX + Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** What a cashier typed, as a stored code: any case, with or without the prefix and spaces. */
export function normalizeCode(input: string): string | null {
  let text = input.toUpperCase().replace(/[\s-]/g, "");
  if (text.length === 8 && text.startsWith("RG")) text = text.slice(2);
  if (text.length !== 6 || [...text].some((c) => !CODE_ALPHABET.includes(c))) return null;
  return PREFIX + text;
}

/** The POS side of `runchise_promo` codes. Implemented by the Runchise adapter. */
export type PromoIssuer = {
  create(promoId: number, code: string): Promise<number>;
  deactivate(promoId: number, code: string, promoCodeId: number | null): Promise<void>;
  /** The sale the code was used on, if it was. */
  usedOn(code: string): Promise<string | null>;
};

type Who = { orgId: string; memberId: string };
type Method = "counter" | "runchise_promo";
type LiveStatus = "issuing" | "open" | "expiring";

export type LiveCode = {
  id: string;
  code: string;
  rewardName: string;
  stampCost: number;
  method: Method;
  status: LiveStatus;
  expiresAt: Date;
  /** By the database's clock, for a countdown. */
  secondsLeft: number;
};

const isLive = (status: string) => status === "issuing" || status === "open" || status === "expiring";

export async function liveCode(db: Queryable, who: Who): Promise<LiveCode | null> {
  const [r] = await db`
    select c.id, c.code, c.stamp_cost, c.method, c.status, c.expires_at, r.name,
           greatest(0, extract(epoch from c.expires_at - now()))::int as seconds_left
    from reward_codes c join rewards r on r.id = c.reward_id
    where c.org_id = ${who.orgId} and c.member_id = ${who.memberId}
      and c.status in ('issuing', 'open', 'expiring')`;
  if (!r) return null;
  return { id: r.id, code: r.code, rewardName: r.name, stampCost: r.stamp_cost, method: r.method, status: r.status, expiresAt: r.expires_at, secondsLeft: r.seconds_left };
}

const lockMember = (tx: Queryable, orgId: string, memberId: string) =>
  tx`select status, phone_verified_at from members where org_id = ${orgId} and id = ${memberId} for update`;

export type OpenResult =
  | { status: "opened"; code: LiveCode }
  | { status: "not_member" | "not_confirmed" | "no_reward" | "not_enough" | "already_open" | "failed" };

/** Holds the stamps and gives the member a code. */
export async function openCode(
  db: Db,
  who: Who,
  rewardId: string,
  opts: { issuer?: PromoIssuer | null; now?: Date } = {},
): Promise<OpenResult> {
  const now = opts.now ?? new Date();
  // A code that ran out a moment ago must not block the next one, whether or not the worker has run.
  await settleCodes(db, who.orgId, { memberId: who.memberId, issuer: opts.issuer, now });

  const created = await db.begin(async (tx) => {
    const [member] = await lockMember(tx, who.orgId, who.memberId);
    if (!member || member.status !== "active") return { status: "not_member" } as const;
    if (!member.phone_verified_at) return { status: "not_confirmed" } as const;
    const [reward] = await tx`
      select id, stamp_cost, runchise_promo_id::text as promo from rewards
      where org_id = ${who.orgId} and id = ${rewardId} and active`;
    if (!reward) return { status: "no_reward" } as const;
    if (await liveCode(tx, who)) return { status: "already_open" } as const;
    if ((await balance(tx, who)) < reward.stamp_cost) return { status: "not_enough" } as const;

    const [settings] = await tx`select redeem_method, code_lifetime_seconds from settings where org_id = ${who.orgId}`;
    const method: Method = settings?.redeem_method ?? "counter";
    if (method === "runchise_promo" && (!opts.issuer || reward.promo === null)) return { status: "failed" } as const;
    const expiresAt = new Date(now.getTime() + (settings?.code_lifetime_seconds ?? 900) * 1000);

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      // The only possible conflict here is the same text being live for someone else.
      const [row] = await tx`
        insert into reward_codes (org_id, member_id, reward_id, code, stamp_cost, method, status, expires_at)
        values (${who.orgId}, ${who.memberId}, ${reward.id}, ${code}, ${reward.stamp_cost}, ${method},
                ${method === "counter" ? "open" : "issuing"}, ${expiresAt})
        on conflict do nothing
        returning id`;
      if (!row) continue;
      await hold(tx, { ...who, codeId: row.id, stamps: reward.stamp_cost });
      return { status: "created", id: row.id as string, code, method, promo: Number(reward.promo) } as const;
    }
    return { status: "failed" } as const;
  });
  if (created.status !== "created") return created;

  if (created.method === "runchise_promo") {
    try {
      const promoCodeId = await opts.issuer!.create(created.promo, created.code);
      await db`
        update reward_codes set status = 'open', runchise_promo_code_id = ${promoCodeId}
        where org_id = ${who.orgId} and id = ${created.id} and status = 'issuing'`;
    } catch (err) {
      log.warn("promo code not created", { member: who.memberId, error: errorText(err) });
      // The request may have reached Runchise: cancel properly, which deactivates before releasing.
      await db`update reward_codes set cancel_requested_at = ${now} where org_id = ${who.orgId} and id = ${created.id}`;
      await closeCode(db, who.orgId, created.id, opts.issuer, now);
      return { status: "failed" };
    }
  }
  const code = await liveCode(db, who);
  return code ? { status: "opened", code } : { status: "failed" };
}

/** Marks a live code used and records it in the ledger. Returns false if it was no longer live. */
export async function markUsed(db: Db, orgId: string, codeId: string, saleId: string, now = new Date()): Promise<boolean> {
  return db.begin(async (tx) => {
    const [found] = await tx`select member_id from reward_codes where org_id = ${orgId} and id = ${codeId}`;
    if (!found) return false;
    await lockMember(tx, orgId, found.member_id);
    const [row] = await tx`select status from reward_codes where id = ${codeId} for update`;
    if (!isLive(row.status)) return false;
    await redeem(tx, { orgId, memberId: found.member_id, codeId, saleRef: saleId });
    await tx`
      update reward_codes set status = 'redeemed', closed_at = ${now}, redeemed_sale_id = ${saleId}
      where id = ${codeId}`;
    return true;
  });
}

/**
 * Ends one live code that ran out or was cancelled, giving the stamps back. A promo code is
 * deactivated and checked for use first; if Runchise can't be asked, it waits as `expiring`.
 */
async function closeCode(
  db: Db,
  orgId: string,
  codeId: string,
  issuer: PromoIssuer | null | undefined,
  now: Date,
): Promise<"released" | "redeemed" | "waiting" | "gone"> {
  const [code] = await db`
    select c.code, c.status, c.method, c.member_id, c.runchise_promo_code_id::text as promo_code_id,
           r.runchise_promo_id::text as promo_id
    from reward_codes c join rewards r on r.id = c.reward_id
    where c.org_id = ${orgId} and c.id = ${codeId}`;
  if (!code || !isLive(code.status)) return "gone";

  if (code.method === "runchise_promo") {
    await db`update reward_codes set status = 'expiring' where id = ${codeId} and status in ('issuing', 'open')`;
    if (!issuer) return "waiting";
    try {
      await issuer.deactivate(
        Number(code.promo_id),
        code.code,
        code.promo_code_id === null ? null : Number(code.promo_code_id),
      );
      const saleId = await issuer.usedOn(code.code);
      if (saleId) return (await markUsed(db, orgId, codeId, saleId, now)) ? "redeemed" : "gone";
    } catch (err) {
      log.warn("promo code not closed yet", { member: code.member_id, error: errorText(err) });
      return "waiting";
    }
  }

  return db.begin(async (tx) => {
    await lockMember(tx, orgId, code.member_id);
    const [row] = await tx`select status, cancel_requested_at from reward_codes where id = ${codeId} for update`;
    if (!isLive(row.status)) return "gone";
    await release(tx, { orgId, memberId: code.member_id, codeId });
    await tx`
      update reward_codes set status = ${row.cancel_requested_at ? "cancelled" : "expired"}, closed_at = ${now}
      where id = ${codeId}`;
    return "released";
  });
}

/** Ends every code that ran out or was cancelled. Safe to run often and from two processes. */
export async function settleCodes(
  db: Db,
  orgId: string,
  opts: { memberId?: string; issuer?: PromoIssuer | null; now?: Date } = {},
): Promise<number> {
  const now = opts.now ?? new Date();
  const due = await db`
    select id from reward_codes
    where org_id = ${orgId} and status in ('issuing', 'open', 'expiring')
      and (expires_at <= ${now} or cancel_requested_at is not null or status = 'expiring')
      ${opts.memberId ? db`and member_id = ${opts.memberId}` : db``}`;
  let released = 0;
  for (const row of due) {
    if ((await closeCode(db, orgId, row.id, opts.issuer, now)) === "released") released++;
  }
  return released;
}

/** The member changes their mind. */
export async function cancelCode(
  db: Db,
  who: Who,
  opts: { issuer?: PromoIssuer | null; now?: Date } = {},
): Promise<"cancelled" | "used" | "waiting" | "none"> {
  const now = opts.now ?? new Date();
  const code = await liveCode(db, who);
  if (!code) return "none";
  await db`update reward_codes set cancel_requested_at = ${now} where id = ${code.id} and cancel_requested_at is null`;
  const outcome = await closeCode(db, who.orgId, code.id, opts.issuer, now);
  if (outcome === "released") return "cancelled";
  if (outcome === "redeemed") return "used";
  return outcome === "waiting" ? "waiting" : "none";
}

export type RedeemResult =
  | { status: "redeemed"; memberId: string; memberName: string; memberNo: number; rewardName: string; stampCost: number }
  | { status: "not_found" | "already_used" | "expired" | "use_in_pos" | "blocked" };

/** A cashier takes a member's code on the counter page. */
export async function redeemAtCounter(db: Db, admin: AdminIdentity, input: string, now = new Date()): Promise<RedeemResult> {
  const code = normalizeCode(input);
  if (!code) return { status: "not_found" };
  return db.begin(async (tx) => {
    // Live codes are unique, so the newest row with this text is the one meant.
    const [found] = await tx`
      select id, member_id from reward_codes where org_id = ${admin.orgId} and code = ${code}
      order by created_at desc limit 1`;
    if (!found) return { status: "not_found" } as const;
    await lockMember(tx, admin.orgId, found.member_id);
    const [row] = await tx`
      select c.status, c.method, c.expires_at, c.cancel_requested_at, c.stamp_cost, r.name as reward_name,
             m.name as member_name, m.member_no, m.status as member_status
      from reward_codes c
      join rewards r on r.id = c.reward_id
      join members m on m.id = c.member_id
      where c.id = ${found.id} for update of c`;
    if (row.status === "redeemed") return { status: "already_used" } as const;
    if (row.status !== "open" || row.cancel_requested_at || row.expires_at <= now) return { status: "expired" } as const;
    if (row.method !== "counter") return { status: "use_in_pos" } as const;
    if (row.member_status !== "active") return { status: "blocked" } as const;

    await redeem(tx, {
      orgId: admin.orgId,
      memberId: found.member_id,
      codeId: found.id,
      saleRef: `counter:${found.id}`,
      detail: { adminUserId: admin.id },
    });
    await tx`
      update reward_codes set status = 'redeemed', closed_at = ${now}, redeemed_by = ${admin.id}
      where id = ${found.id}`;
    await writeAudit(tx, admin, {
      action: "reward.redeem",
      targetType: "member",
      targetId: found.member_id,
      after: { reward: row.reward_name, stamps: row.stamp_cost },
    });
    return {
      status: "redeemed",
      memberId: found.member_id,
      memberName: row.member_name,
      memberNo: row.member_no,
      rewardName: row.reward_name,
      stampCost: row.stamp_cost,
    } as const;
  });
}
