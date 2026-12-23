/** Things a person should look at (`sync_problems`). Raising an open one again does nothing. */
import type { Db, Queryable } from "@/db/client";
import { writeAudit, type AdminIdentity } from "./admin/audit";

export type ProblemKind =
  | "duplicate_runchise_customer"
  | "runchise_customer_taken"
  | "refund_needs_review"
  | "sale_customer_changed"
  | "sale_lines_unreadable"
  | "totals_mismatch"
  | "reward_used_after_release"
  | "runchise_archive_failed";

/**
 * Problems about one past sale or day: once a person resolves it, it stays resolved unless the facts
 * change. The others describe a state that is still broken until fixed, so they come back.
 */
const SETTLED_BY_RESOLVING: ProblemKind[] = [
  "refund_needs_review",
  "sale_customer_changed",
  "sale_lines_unreadable",
  "totals_mismatch",
  "reward_used_after_release",
];

export async function raiseProblem(
  db: Queryable,
  input: { orgId: string; kind: ProblemKind; ref: string; detail?: Record<string, unknown> },
): Promise<void> {
  const detail = db.json((input.detail ?? {}) as never);
  const settles = SETTLED_BY_RESOLVING.includes(input.kind);
  await db`
    insert into sync_problems (org_id, kind, ref, detail)
    select ${input.orgId}, ${input.kind}, ${input.ref}, ${detail}
    where not exists (
      select 1 from sync_problems
      where org_id = ${input.orgId} and kind = ${input.kind} and ref = ${input.ref}
        and (resolved_at is null or (${settles}::boolean and detail = ${detail}::jsonb)))`;
}

export type Problem = {
  id: string;
  kind: ProblemKind;
  ref: string;
  detail: Record<string, unknown>;
  createdAt: Date;
  resolvedAt: Date | null;
  note: string | null;
  /** The member it is about, when there is one. */
  member: { id: string; name: string | null; memberNo: number } | null;
};

/** Open problems oldest first, or the latest resolved ones. */
export async function listProblems(db: Queryable, orgId: string, which: "open" | "resolved", limit = 100): Promise<Problem[]> {
  // The link problems name the member in `ref`; the sale problems in `detail.memberId`.
  const rows = await db`
    select p.id, p.kind, p.ref, p.detail, p.created_at, p.resolved_at, p.note,
           m.id as member_id, m.name as member_name, m.member_no
    from sync_problems p
    left join members m on m.org_id = p.org_id and m.id::text = coalesce(p.detail->>'memberId', p.ref)
    where p.org_id = ${orgId}
      and ${which === "open" ? db`p.resolved_at is null` : db`p.resolved_at is not null`}
    order by ${which === "open" ? db`p.created_at` : db`p.resolved_at desc`} limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    ref: r.ref,
    detail: r.detail,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    note: r.note,
    member: r.member_id ? { id: r.member_id, name: r.member_name, memberNo: r.member_no } : null,
  }));
}

export async function openProblemCount(db: Queryable, orgId: string): Promise<number> {
  const [r] = await db`select count(*)::int as n from sync_problems where org_id = ${orgId} and resolved_at is null`;
  return r.n;
}

/** A person has dealt with it. False if it was not open. */
export async function resolveProblem(db: Db, admin: AdminIdentity, problemId: string, note: string | null): Promise<boolean> {
  return db.begin(async (tx) => {
    const [row] = await tx`
      update sync_problems set resolved_at = now(), resolved_by = ${admin.id}, note = ${note}
      where org_id = ${admin.orgId} and id = ${problemId} and resolved_at is null
      returning kind, ref`;
    if (!row) return false;
    await writeAudit(tx, admin, { action: "problem.resolve", targetType: "problem", targetId: problemId, after: { kind: row.kind } });
    return true;
  });
}

/** Members whose stamps went below zero: earned, spent, then the earning sale was taken back. */
export async function negativeBalances(db: Queryable, orgId: string) {
  const rows = await db`
    select m.id, m.name, m.member_no, sum(l.delta)::int as stamps
    from stamp_ledger l join members m on m.org_id = l.org_id and m.id = l.member_id
    where l.org_id = ${orgId} and m.status <> 'deleted'
    group by m.id, m.name, m.member_no having sum(l.delta) < 0
    order by sum(l.delta)`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, memberNo: r.member_no as number, stamps: r.stamps as number }));
}
