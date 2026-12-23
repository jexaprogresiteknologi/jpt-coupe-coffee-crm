/** Things a person should look at (`sync_problems`). Raising an open one again does nothing. */
import type { Queryable } from "@/db/client";

export type ProblemKind =
  | "duplicate_runchise_customer"
  | "runchise_customer_taken"
  | "refund_needs_review"
  | "sale_customer_changed"
  | "sale_lines_unreadable"
  | "totals_mismatch";

/**
 * Problems about one past sale or day: once a person resolves it, it stays resolved unless the facts
 * change. The others describe a state that is still broken until fixed, so they come back.
 */
const SETTLED_BY_RESOLVING: ProblemKind[] = [
  "refund_needs_review",
  "sale_customer_changed",
  "sale_lines_unreadable",
  "totals_mismatch",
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
