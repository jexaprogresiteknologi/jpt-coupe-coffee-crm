/**
 * The stamp ledger. The only module that writes `stamp_ledger` rows.
 *
 * Rules (docs/crm/02-data-model.md):
 * - Append-only. A correction is a new row; nothing here updates or deletes.
 * - Idempotent by the database's unique key (org, source, source_ref, kind, member). Repeating a call
 *   returns `already_done` and writes nothing.
 * - Stamps are integers. A balance is the sum of the member's rows; holds are negative rows, so they
 *   are already subtracted from what a member can spend.
 * - Every write runs in a transaction that first locks the member's row, so two operations on one
 *   member never interleave (two holds cannot both pass the balance check).
 *
 * Pass either the pool or an open transaction as `db`; inside a transaction the ledger's own
 * transaction becomes a savepoint, so callers can group a ledger write with other writes.
 */
import type { Db, Queryable } from "@/db/client";
import type { TransactionSql } from "postgres";

export type LedgerKind = "earn" | "reverse" | "hold" | "release" | "redeem" | "adjust" | "expire" | "opening";
export type LedgerSource = "runchise_sale" | "reward_code" | "admin" | "system";

export type LedgerEntry = {
  id: string;
  orgId: string;
  memberId: string;
  kind: LedgerKind;
  delta: number;
  source: LedgerSource;
  sourceRef: string;
  detail: Record<string, unknown>;
  createdAt: Date;
};

export type WriteResult = { status: "created" | "already_done"; entry: LedgerEntry };

export type LedgerErrorCode =
  | "invalid"
  | "member_not_found"
  | "insufficient_balance"
  | "unknown_earn"
  | "over_reversal"
  | "unknown_hold"
  | "hold_closed";

export class LedgerError extends Error {
  constructor(
    readonly code: LedgerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LedgerError";
  }
}

type Who = { orgId: string; memberId: string };
type Detail = Record<string, unknown>;

type Row = {
  id: string;
  org_id: string;
  member_id: string;
  kind: LedgerKind;
  delta: number;
  source: LedgerSource;
  source_ref: string;
  detail: Detail;
  created_at: Date;
};

function toEntry(r: Row): LedgerEntry {
  return {
    id: r.id,
    orgId: r.org_id,
    memberId: r.member_id,
    kind: r.kind,
    delta: r.delta,
    source: r.source,
    sourceRef: r.source_ref,
    detail: r.detail,
    createdAt: r.created_at,
  };
}

function positiveInt(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new LedgerError("invalid", `${name} must be a positive integer`);
  return value;
}

function ref(value: string, name: string): string {
  if (typeof value !== "string" || value.trim() === "" || value.length > 200) {
    throw new LedgerError("invalid", `${name} must be a non-empty string of at most 200 characters`);
  }
  return value;
}

type Tx = TransactionSql;

type Plan = {
  kind: LedgerKind;
  source: LedgerSource;
  sourceRef: string;
  /** Computed after the lock is held and no row with this key exists; may throw LedgerError. */
  prepare: (tx: Tx) => Promise<{ delta: number; detail?: Detail }>;
};

async function append(db: Queryable, who: Who, plan: Plan): Promise<WriteResult> {
  // Both Sql and TransactionSql have begin(); on a transaction it opens a savepoint (postgres.js 4).
  return (db as Db).begin(async (tx) => {
    const locked = await tx`select id from members where org_id = ${who.orgId} and id = ${who.memberId} for update`;
    if (locked.length === 0) throw new LedgerError("member_not_found", "member not found");

    const existing = () => tx<Row[]>`
      select * from stamp_ledger
      where org_id = ${who.orgId} and member_id = ${who.memberId}
        and source = ${plan.source} and source_ref = ${plan.sourceRef} and kind = ${plan.kind}`;

    const done = await existing();
    if (done.length > 0) return { status: "already_done", entry: toEntry(done[0]) } as const;

    const { delta, detail } = await plan.prepare(tx);
    const inserted = await tx<Row[]>`
      insert into stamp_ledger (org_id, member_id, kind, delta, source, source_ref, detail)
      values (${who.orgId}, ${who.memberId}, ${plan.kind}, ${delta}, ${plan.source}, ${plan.sourceRef},
              ${tx.json((detail ?? {}) as never)})
      on conflict (org_id, source, source_ref, kind, member_id) do nothing
      returning *`;
    if (inserted.length > 0) return { status: "created", entry: toEntry(inserted[0]) } as const;
    // Only reachable if something wrote the same key without taking the member lock.
    return { status: "already_done", entry: toEntry((await existing())[0]) } as const;
  });
}

async function balanceIn(tx: Queryable, who: Who): Promise<number> {
  const [r] = await tx`
    select coalesce(sum(delta), 0)::int as balance from stamp_ledger
    where org_id = ${who.orgId} and member_id = ${who.memberId}`;
  return r.balance as number;
}

/** Current stamps: the sum of the member's ledger rows. Can be negative after a void. */
export async function balance(db: Queryable, who: Who): Promise<number> {
  return balanceIn(db, who);
}

/** Stamps for a paid sale. The sale id is the idempotency key. */
export async function earn(db: Queryable, who: Who & { saleRef: string; stamps: number; detail?: Detail }) {
  const stamps = positiveInt(who.stamps, "stamps");
  const sourceRef = ref(who.saleRef, "saleRef");
  return append(db, who, {
    kind: "earn",
    source: "runchise_sale",
    sourceRef,
    prepare: async () => ({ delta: stamps, detail: who.detail }),
  });
}

/** Opening balance written once by the first-run script (owner decision O5). */
export async function opening(db: Queryable, who: Who & { ref: string; stamps: number; detail?: Detail }) {
  const stamps = positiveInt(who.stamps, "stamps");
  const sourceRef = ref(who.ref, "ref");
  return append(db, who, {
    kind: "opening",
    source: "system",
    sourceRef,
    prepare: async () => ({ delta: stamps, detail: who.detail }),
  });
}

/**
 * Takes back stamps earned on a sale (void or refund).
 *
 * `earnRef` is the sale the stamps were earned on; it must have an earn row for this member, and no
 * more than was earned may be reversed in total. `ref` is the idempotency key of this reversal: the
 * sale id again for a void, `saleid:refund:n` for a refund. Use `stamps: "all"` to reverse whatever
 * is left of that earn. The balance may go below zero if the stamps were already spent.
 */
export async function reverse(
  db: Queryable,
  who: Who & { earnRef: string; ref?: string; stamps: number | "all"; detail?: Detail },
) {
  const earnRef = ref(who.earnRef, "earnRef");
  const sourceRef = ref(who.ref ?? who.earnRef, "ref");
  const wanted = who.stamps === "all" ? "all" : positiveInt(who.stamps, "stamps");
  return append(db, who, {
    kind: "reverse",
    source: "runchise_sale",
    sourceRef,
    prepare: async (tx) => {
      const [earned] = await tx`
        select coalesce(sum(delta), 0)::int as total from stamp_ledger
        where org_id = ${who.orgId} and member_id = ${who.memberId}
          and kind = 'earn' and source = 'runchise_sale' and source_ref = ${earnRef}`;
      if (earned.total === 0) throw new LedgerError("unknown_earn", "no earn row for that sale");
      const [taken] = await tx`
        select coalesce(-sum(delta), 0)::int as total from stamp_ledger
        where org_id = ${who.orgId} and member_id = ${who.memberId}
          and kind = 'reverse' and source = 'runchise_sale' and detail->>'earnRef' = ${earnRef}`;
      const remaining = (earned.total as number) - (taken.total as number);
      const amount = wanted === "all" ? remaining : wanted;
      if (amount <= 0 || amount > remaining) {
        throw new LedgerError("over_reversal", "more than the remaining earned stamps would be reversed");
      }
      return { delta: -amount, detail: { ...who.detail, earnRef } };
    },
  });
}

/** Sets stamps aside for an open reward code. Refused if the balance does not cover it. */
export async function hold(db: Queryable, who: Who & { codeId: string; stamps: number; detail?: Detail }) {
  const stamps = positiveInt(who.stamps, "stamps");
  const sourceRef = ref(who.codeId, "codeId");
  return append(db, who, {
    kind: "hold",
    source: "reward_code",
    sourceRef,
    prepare: async (tx) => {
      if ((await balanceIn(tx, who)) < stamps) {
        throw new LedgerError("insufficient_balance", "not enough stamps for this hold");
      }
      return { delta: -stamps, detail: who.detail };
    },
  });
}

async function openHold(tx: Tx, who: Who, codeId: string) {
  const [held] = await tx`
    select delta from stamp_ledger
    where org_id = ${who.orgId} and member_id = ${who.memberId}
      and kind = 'hold' and source = 'reward_code' and source_ref = ${codeId}`;
  if (!held) throw new LedgerError("unknown_hold", "no hold for that code");
  const closing = await tx`
    select kind from stamp_ledger
    where org_id = ${who.orgId} and member_id = ${who.memberId}
      and kind in ('release', 'redeem') and source = 'reward_code' and source_ref = ${codeId}`;
  if (closing.length > 0) throw new LedgerError("hold_closed", `hold already ${closing[0].kind === "release" ? "released" : "redeemed"}`);
  return held.delta as number;
}

/** Returns the stamps of an unused code (expired or cancelled). Only for a hold that is still open. */
export async function release(db: Queryable, who: Who & { codeId: string; detail?: Detail }) {
  const sourceRef = ref(who.codeId, "codeId");
  return append(db, who, {
    kind: "release",
    source: "reward_code",
    sourceRef,
    prepare: async (tx) => ({ delta: -(await openHold(tx, who, sourceRef)), detail: who.detail }),
  });
}

/**
 * Marks a code as used on a paid sale. The hold already removed the stamps, so the row has delta 0
 * and records the sale. Only for a hold that is still open.
 */
export async function redeem(db: Queryable, who: Who & { codeId: string; saleRef: string; detail?: Detail }) {
  const sourceRef = ref(who.codeId, "codeId");
  const saleRef = ref(who.saleRef, "saleRef");
  return append(db, who, {
    kind: "redeem",
    source: "reward_code",
    sourceRef,
    prepare: async (tx) => {
      await openHold(tx, who, sourceRef);
      return { delta: 0, detail: { ...who.detail, saleRef } };
    },
  });
}

/**
 * A staff correction. `adjustmentId` is the idempotency key (one per button press). Reason is
 * required. Limits for staff are enforced by the caller (A-01), not here.
 */
export async function adjust(
  db: Queryable,
  who: Who & { adjustmentId: string; delta: number; adminUserId: string; reason: string; note?: string },
) {
  if (!Number.isSafeInteger(who.delta) || who.delta === 0) throw new LedgerError("invalid", "delta must be a non-zero integer");
  const sourceRef = ref(who.adjustmentId, "adjustmentId");
  const reason = ref(who.reason, "reason");
  return append(db, who, {
    kind: "adjust",
    source: "admin",
    sourceRef,
    prepare: async () => ({
      delta: who.delta,
      detail: { adminUserId: who.adminUserId, reason, ...(who.note ? { note: who.note } : {}) },
    }),
  });
}

/** Stamps lost by policy (O4). Cannot take more than the member has. */
export async function expire(db: Queryable, who: Who & { ref: string; stamps: number; detail?: Detail }) {
  const stamps = positiveInt(who.stamps, "stamps");
  const sourceRef = ref(who.ref, "ref");
  return append(db, who, {
    kind: "expire",
    source: "system",
    sourceRef,
    prepare: async (tx) => {
      if ((await balanceIn(tx, who)) < stamps) {
        throw new LedgerError("insufficient_balance", "cannot expire more stamps than the balance");
      }
      return { delta: -stamps, detail: who.detail };
    },
  });
}
