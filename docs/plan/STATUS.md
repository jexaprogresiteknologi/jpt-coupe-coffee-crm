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
| E-01 | Registration and Runchise link | doing | 23 Dec 2026. Pages, accounts, phone confirmation by a WhatsApp code that staff check (ADR 0008), terms and privacy links. Runchise find/create/link and retry job **built, unverified**. Open: live test (S-02, S-03) |
| E-02 | Card and QR | doing | 23 Dec 2026. Card with level, stamps, size from the cheapest reward. Open: QR (S-03), PWA manifest, device and Lighthouse checks |
| E-03 | Earn rule | doing | 23 Dec 2026. Rule, caps, command and `/admin/settings` built. Open: the numbers (O1), excluding reward lines (S-04) |
| E-04 | Sales sync | doing | 23 Dec 2026. **Built, unverified**; catches up after an outage (up to 60 days) and re-reads 7 days for late refunds (ADR 0005); backup per-member sync (ADR 0006); webhook hint |
| E-05 | Voids, refunds and first run | doing | 23 Dec 2026. Void reversal **built, unverified**; partial refunds and daily total differences raise problems. Open: opening stamps (O5), webhook registration (S-05) |
| E-06 | Messages | doing | 23 Dec 2026. Queue with quiet hours, retries, daily cap; welcome, stamps, reward used, code expired, level up and dropping (ADR 0010). Open: a real send through Resend, birthday email |
| E-07 | Staff pilot of earning (M2) | todo | |
| R-01 | Rewards catalog | doing | 23 Dec 2026. `/admin/rewards` built. Open: the owner's rewards (O1, O4), promo check (S-04) |
| R-02 | Phone verification | todo | After S-07 approval. Meanwhile staff confirm numbers (ADR 0008) |
| R-03 | Issue and redeem codes | doing | 23 Dec 2026. Member redeem, counter page, benefit limits (ADR 0009); promo-code method **built, unverified**. Open: counter pilot on the real till device |
| R-04 | Expiry and cancel | doing | 23 Dec 2026. Built: 15-minute codes, cancel, release. Done for counter codes; for promo codes the wait for Runchise is **unverified** (tested against a fake, needs S-04) |
| R-05 | History | done | 22 Dec 2026. `/member/history`: purchases and stamp changes in plain words |
| R-06 | Staff pilot of redemption (M3) | todo |  |
| A-01 | Members and adjustments | done | 23 Dec 2026. List, detail, edit, stamp correction, block, confirm number, relink, export, delete; owner, staff and cashier accounts. Not tried on a real tablet |
| A-02 | Problems and reconciliation | doing | 23 Dec 2026. Problems page, resolve, negative balances, nightly total check (**unverified** against Runchise) |
| A-03 | Today and reports | doing | 23 Dec 2026. Overview, reports with CSV. Open: reward cost, average for all customers |
| L-01 | Privacy and agreements | doing | 23 Dec 2026. Draft `/terms` and `/privacy` in Indonesian, consent records, export and deletion. Open: review, open points, the Coupé-JEXA agreement |
| L-02 | Production readiness | doing | 23 Dec 2026. CI, security headers, health check, alerts, encrypted backups; restore rehearsed on a development database (`docs/runbook.md`). Open: the server, off-server copies, uptime monitor, drill on the server |
| L-03 | Counter materials and training | todo | |
| L-04 | UAT | todo | |
| L-05 | Public launch (M4) | todo | Site half prepared on branch `launch/crm-membership` (17 Dec 2026): membership button and card copy link to `/member/join`, nav has "Member sign in", waitlist route and form removed. Not merged: needs the waitlist broadcast, Runchise link (F-02/S-02), welcome email (E-06) and privacy notice (L-01) first |

Loyalty levels (ADR 0007, 22 Dec 2026): built with placeholder thresholds and benefits. Open: the owner's
numbers and benefits, and how benefits are given at the counter.
