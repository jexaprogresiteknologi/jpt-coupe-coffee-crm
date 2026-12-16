# ADR 0003 — Job scheduler: in-process interval loop with Postgres advisory locks

Status: accepted (task F-01, 16 Dec 2026)

## Context

The worker runs a handful of periodic jobs: sales sync every 30 s, code expiry every minute, re-check
every 15 min, nightly reconciliation, message sending, purge of old login codes. Every job is
idempotent by design (unique keys in the database). One worker container in v1.

## Decision

A small scheduler in `src/crm/jobs/scheduler.ts`: each job has a name and an interval; a job never
overlaps itself; before running, it takes `pg_try_advisory_lock(hashtext(name))` on a reserved
connection, so a second worker (during a deploy, or later scaling) skips a job that is already running
elsewhere. Errors are logged (job name and error message only) and the job runs again at the next tick.
Shutdown on SIGTERM waits for running jobs.

## Alternatives rejected

`pg-boss` / BullMQ: durable queues and retries we do not need yet; the `messages` table is already our
queue for sending, and the other jobs are polling loops. Revisit if a job needs persistence beyond what
its own table gives. `node-cron`: wall-clock schedules only; we need fixed intervals plus one nightly
time, and the nightly one can be computed in the job from the outlet timezone setting.
