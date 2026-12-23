# Status

Update this file in the same commit as the work. States: `todo`, `doing`, `done`, `blocked: <reason>`.
For anything tested on hardware (scanner, cashier device, phones), record the model.

| Task | Title | State | Notes |
|---|---|---|---|
| S-01 | API access | todo | Needs O9: owner creates the key |
| S-02 | Does a sale carry the customer? | todo | Blocks Phase 2 |
| S-03 | Attaching a member at the counter | todo | |
| S-04 | Promo codes round trip | todo | Blocks Phase 3 |
| S-05 | Webhooks | todo | |
| S-06 | Current loyalty state | todo | |
| S-07 | WhatsApp Business setup | todo | Long lead time; start first |
| S-08 | Owner decisions | todo | |
| S-09 | Update the design | todo | |
| F-01 | Database, worker and tooling | done | 16 Dec 2026. ADRs 0001-0004. `npm test` needs Docker (`db-test`). Smoke run of the full stack done on a dev machine |
| F-02 | Runchise client | doing | 22 Dec 2026. **Built, unverified**: client, shared limiter, retries, schemas, money conversion, `runchise:check`. No live fixtures yet (needs S-01, S-02). See `docs/runchise-handover.md` |
| F-03 | Stamp ledger | done | 16 Dec 2026. `src/crm/ledger`; 1,000-random-operation, concurrency and idempotency tests pass against PostgreSQL |
| F-04 | Member sign-in | done | 16 Dec 2026. `/api/auth/{request-code,verify,logout}` (API only; the screens came with E-01). Runchise phone format still open (S-03); `normalizePhone` only produces E.164 |
| F-05 | Admin sign-in and shell | done | 16 Dec 2026. `/admin/login`, Today, Admin users, Audit log; `npm run admin:create-owner`. Checked live against `next start` with real sessions. Not tested on a phone/tablet |
| E-01 | Registration and Runchise link | doing | 22 Dec 2026. Pages and accounts done. Runchise find/create/link and retry job **built, unverified** (off until `RUNCHISE_ENABLED=true`). Open: live test (S-02, S-03), welcome email (E-06), privacy notice link (L-01) |
| E-02 | Card and QR | doing | 22 Dec 2026. Card with level, stamps and recent visits. Open: QR (S-03), PWA manifest, device and Lighthouse checks |
| E-03 | Earn rule | doing | 22 Dec 2026. Pure rule, caps and `earn-rule` command built. Open: the numbers (O1), admin screen, excluding reward lines, tiers (`docs/adr/proposals/001-tiers.md`) |
| E-04 | Sales sync | doing | 22 Dec 2026. **Built, unverified** against a fake Runchise only; two-day window instead of a cursor (ADR 0005); backup per-member sync behind `RUNCHISE_SYNC_MODE` (ADR 0006). Open: queue the stamps-added message (E-06) |
| E-05 | Voids, refunds and first run | doing | 22 Dec 2026. Void reversal **built, unverified**; partial refunds raise a problem for a person. Open: opening stamps (O5), webhook (S-05), negative balances in admin (A-02) |
| E-06 | Messages | todo | |
| E-07 | Staff pilot of earning (M2) | todo | |
| R-01 | Rewards catalog | todo | After S-04, O4 |
| R-02 | Phone verification | todo | After S-07 approval |
| R-03 | Issue and redeem codes | todo | |
| R-04 | Expiry and cancel | todo | |
| R-05 | History | done | 22 Dec 2026. `/member/history`: purchases and stamp changes in plain words |
| R-06 | Staff pilot of redemption (M3) | todo | |
| A-01 | Members and adjustments | doing | 23 Dec 2026. Members list (level filter, sorting, pages), detail, stamp correction with staff limit, block; desktop layout. Open: relink, data export and delete |
| A-02 | Problems and reconciliation | todo | |
| A-03 | Today and reports | doing | 23 Dec 2026. Overview with headline figures, spending by month and members by level. Open: the reports in `05-admin.md`, CSV export |
| L-01 | Privacy and agreements | todo | |
| L-02 | Production readiness | todo | |
| L-03 | Counter materials and training | todo | |
| L-04 | UAT | todo | |
| L-05 | Public launch (M4) | todo | Site half prepared on branch `launch/crm-membership` (17 Dec 2026): membership button and card copy link to `/member/join`, nav has "Member sign in", waitlist route and form removed. Not merged: needs the waitlist broadcast, Runchise link (F-02/S-02), welcome email (E-06) and privacy notice (L-01) first |

Loyalty levels (ADR 0007, 22 Dec 2026): built with placeholder thresholds and benefits. Open: the owner's
numbers and benefits, and how benefits are given at the counter.
