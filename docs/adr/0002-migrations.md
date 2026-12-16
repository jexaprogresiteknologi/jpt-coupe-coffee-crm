# ADR 0002 — Migrations: plain SQL files with a small runner

Status: accepted (task F-01, 16 Dec 2026)

## Context

The data model (`docs/crm/02-data-model.md`) says the migrations are the executable definition. They must
create roles' grants, triggers and extensions, and they must run on every start of the stack with the
owner role, while the web and worker processes connect as a restricted app role.

## Decision

Numbered `.sql` files in `src/db/migrations/`, applied in order by `src/db/migrate.ts`:

- one transaction per file; the applied file name is recorded in `schema_migrations` in the same
  transaction;
- a session advisory lock so two starts cannot migrate at once;
- forward-only (no down migrations); a mistake is fixed by a new file;
- before the first file, the runner creates or updates the app role `crm_app` with the password from
  `APP_DB_PASSWORD`, so migrations can `GRANT` to it.

In Docker, a one-shot `migrate` service runs it with the owner URL before `web` and `worker` start.
Neither of those two has the owner credentials.

## Alternatives rejected

`drizzle-kit`/Prisma Migrate (tied to an ORM we did not choose, ADR 0001); `node-pg-migrate` and `ley`
(extra dependency for about 60 lines of code).
