# ADR 0001 — Database toolkit: postgres.js, no ORM

Status: accepted (task F-01, 16 Dec 2026)

## Context

The CRM needs PostgreSQL features that carry correctness rules: `citext`, partial unique indexes,
triggers, role grants (`INSERT`/`SELECT` only on `stamp_ledger`), row locks and advisory locks. The code
runs in two places: Next.js route handlers and a plain Node worker. `src/crm` must not import Next.

## Options considered

- **postgres.js 4.x** (`postgres`): tagged-template SQL, pure JS, transactions with savepoints, reserved
  connections (needed for session advisory locks), `PostgresError.code` for SQLSTATE checks. Node 18+.
- **pg (node-postgres)**: also fine; callback-style parameters, no built-in transaction helper.
- **Drizzle / Prisma / Kysely**: type-safe query building, but the rules that matter here (grants,
  triggers, partial unique indexes, locks) are written in SQL anyway, and an ORM's migration tool would
  have to be bypassed for them.

## Decision

Use **postgres.js** with hand-written SQL. Row types are declared next to the code that uses them.
`sql.begin` nested inside a transaction becomes a savepoint (checked in the v4.3 README), so ledger
functions accept either the pool or a transaction and callers can compose them in one transaction.

## Consequences

- No generated types; queries are covered by tests against a real PostgreSQL.
- `bigint` and `numeric` columns come back as strings (postgres.js default). Money and stamps are
  `integer`/`bigint` columns; a `bigint` that may exceed 2^53 is never converted to `Number` silently.
- Dates are read as `Date`; `timestamptz` columns only. Parameters that the query does not type need a
  cast (`${x}::timestamptz`), per the v4 notes.
