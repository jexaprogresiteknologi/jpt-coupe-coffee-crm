# 0011 — Backups and monitoring

Date: 2026-12-23. Status: accepted.

## Decision

- A compose service from the same `postgres:18` image runs `pg_dump` daily, encrypted with `openssl`
  (AES-256, PBKDF2). No extra image or paid service.
- `/api/health` reports database, worker and sales sync. The worker emails `ALERT_EMAIL` when sync,
  sign-in email or backups stop.
- A stopped server cannot send mail, so an **external uptime monitor** on `/api/health` is still needed.

## Consequences

The encryption is not authenticated: it keeps a copied file private but does not prove it unchanged.
The off-server copy depends on a destination that has to be chosen (see `docs/runbook.md`).
