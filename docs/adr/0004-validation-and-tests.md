# ADR 0004 — Validation: Zod; tests: Vitest

Status: accepted (task F-01, 16 Dec 2026; Zod is installed by the first task that uses it, F-04)

## Validation

**Zod 4** for request bodies and, later, for Runchise responses (`03-runchise-integration.md` requires
schema validation: an unexpected shape is an error). One library for both, TypeScript inference, no code
generation. Valibot is smaller but Zod is the more widely known and the bundle size does not matter on
the server.

## Tests

**Vitest 5** (engines `^22.12 || ^24`, so it runs on the local Node 22.14 and the Docker Node 24).
Next.js documents a Vitest setup for unit tests (`node_modules/next/dist/docs/app/guides/testing/vitest.md`);
we only need the node environment because `src/crm` has no React. Async Server Components are not unit
tested (as that guide notes); route handlers are tested by calling their exported functions.

Database tests run against a real PostgreSQL started by `docker compose --profile test up -d db-test`
(tmpfs storage, bound to 127.0.0.1 only). A global setup creates a fresh database per run and applies the
migrations. Each test creates its own organisation, so tests do not clean up: the ledger cannot be
deleted from, by design.

`@types/node` was raised from 20 to 24 to match the Dockerfile's Node 24 and Vitest's peer range.
