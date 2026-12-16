# Phases 1 to 4

Each task lists what to **Build** and how it is **Accepted**. Tests are part of the task.

## Phase 1 — Foundation

### F-01 — Database, worker and tooling

- **Build.** PostgreSQL and `worker` services in `docker-compose.yml`; migrations for the tables in
  `02-data-model.md` that Phases 1–2 need; a database role for the app with `INSERT`/`SELECT` only on
  `stamp_ledger`; dev seed with fake members; worker entry point with a scheduler. ADRs for the database
  toolkit, migration tool, job scheduler and validation library, chosen after reading their current docs
  and Next.js 16's docs.
- **Accept.** `docker compose up` starts web, worker and db; migrations run on start; an attempt to
  update a ledger row from the app role fails; the site still builds and works unchanged.

### F-02 — Runchise client

- **Build.** `src/crm/runchise`: typed calls for the endpoints in `03-runchise-integration.md`, limiter
  (50/min), retries, timeouts, schema validation, decimal-string to integer conversion. Fixtures from
  the spike responses (personal data removed).
- **Accept.** Unit tests against fixtures; a test that 120 queued calls take at least 2 minutes; a
  malformed response raises an error; the API key never appears in logs.

### F-03 — Stamp ledger

- **Build.** `src/crm/ledger`: post, reverse, hold, release, redeem, adjust, balance; all writes in a
  transaction; unique-key violations treated as "already done".
- **Accept.** Tests: the same earn posted twice gives one row; reverse of an unknown earn is refused;
  hold beyond the available balance is refused; balance equals the sum of rows after 1,000 random
  operations; concurrent holds for the same member cannot both succeed.

### F-04 — Member sign-in

- **Build.** Email code request and verify (Resend), sessions, rate limits per IP and per email,
  sign-out; phone normalisation helper.
- **Accept.** Code expires after 10 minutes and after 5 wrong tries; the same response for known and
  unknown emails; session cookie is HTTP-only, Secure, SameSite=Lax.

### F-05 — Admin sign-in and shell

- **Build.** `/admin` sign-in for `admin_users`, roles owner/staff, layout and navigation, audit log
  writer. First owner created by a CLI command.
- **Accept.** A member session cannot open `/admin`; staff cannot open owner pages; every admin write
  creates an audit row.

## Phase 2 — Earn

### E-01 — Registration and Runchise link

- **Build.** `/member/join`, consents, linking as in `03-runchise-integration.md` (find, create,
  duplicates, retry when Runchise is down), welcome email.
- **Accept.** Against a Runchise test customer: existing phone links, new phone creates, duplicate
  raises a sync problem; Runchise down leaves the member unlinked and a retry links them later.

### E-02 — Card and QR

- **Build.** `/member` card with real stamps and member number (reusing `LoyaltyCard`), QR in the format
  from S-03, number under it, recent activity; PWA manifest.
- **Accept.** The QR scanned into the Runchise customer field finds the member (manual test, recorded in
  STATUS with device model); Lighthouse mobile performance ≥ 90 on the card page.

### E-03 — Earn rule

- **Build.** `src/crm/rules`: pure function from a sale and settings to stamps and earning lines, per O1.
  Admin settings for categories, minimum price, caps.
- **Accept.** Table-driven tests: quantity, minimum price, excluded categories, reward lines, per-bill
  cap, daily cap across bills, delivery orders.

### E-04 — Sales sync

- **Build.** Job `sync-sales` as in `03-runchise-integration.md`: cursor paging, one transaction per
  sale, earn, queue message, `runchise_sales` rows.
- **Accept.** Replaying the same pages twice gives the same ledger; a crash between pages loses nothing
  and doubles nothing (test kills the job mid-run); a sale for an unknown customer gives no stamps.

### E-05 — Voids, refunds and first run

- **Build.** Re-check job (and webhook handler if S-05 allows); reversal rows; first-run cursor and
  opening stamps per O5.
- **Accept.** A void after sync reverses exactly the earned stamps once; a partial refund reverses the
  refunded drinks; balance can go negative and shows in admin.

### E-06 — Messages

- **Build.** `messages` queue, worker sender for email, templates for welcome and stamps added (daily
  combined), quiet hours, retries.
- **Accept.** Two sales in a day send one email; a Resend failure retries and never affects stamps.

### E-07 — Staff pilot of earning (M2)

- **Build.** Run with staff and 10–20 friendly regulars for one week.
- **Accept.** Every attached sale earned correctly (checked against Runchise); no doubles; member share
  and attach time recorded.

## Phase 3 — Redeem

### R-01 — Rewards catalog

- **Build.** `/admin/rewards` with Runchise promo check; `/member/rewards`; stamp expiry job per O4.
- **Accept.** A reward with a promo id that doesn't exist in Runchise can't be activated.

### R-02 — Phone verification

- **Build.** WhatsApp authentication template, send and verify code, re-verify on phone change. If Meta
  approval is not ready, redemption stays closed (O3) and this task waits.
- **Accept.** Code expires in 10 minutes, 5 attempts; changing phone clears verification.

### R-03 — Issue and redeem codes

- **Build.** Issue flow and code screen; detection of used codes in the sync job.
- **Accept.** Two quick taps issue one code; Runchise failure releases the hold; a code used at the
  counter is marked redeemed within two sync cycles.

### R-04 — Expiry and cancel

- **Build.** Job `expire-codes`; member cancel.
- **Accept.** Stamps are released only after Runchise confirms deactivation; a code used one second before
  expiry is treated as redeemed, not released.

### R-05 — History

- **Build.** `/member/history` in plain words.
- **Accept.** Every ledger kind has a readable line; no internal ids shown.

### R-06 — Staff pilot of redemption (M3)

- **Accept.** Ten real redemptions and three expiries at the counter, all correct.

## Phase 4 — Admin and launch

### A-01 — Members and adjustments

- **Build.** `/admin/members`, member detail, adjust, block, relink, data export and delete.
- **Accept.** Staff limit per adjustment enforced; delete clears personal fields and keeps totals.

### A-02 — Problems and reconciliation

- **Build.** `/admin/problems`; nightly reconciliation job.
- **Accept.** A deliberately missing sale is found the next morning.

### A-03 — Today and reports

- **Build.** `/admin` today page; reports in `05-admin.md`; CSV export.
- **Accept.** Reconciliation tests in `05-admin.md` pass; CSV opens in Excel with Indonesian settings.

### L-01 — Privacy and agreements

- **Build.** Privacy notice (Bahasa Indonesia) and program terms; JEXA–Coupé processing agreement; O7
  and O8 decided.
- **Accept.** Reviewed by someone qualified; linked from registration and footer.

### L-02 — Production readiness

- **Build.** Backups (encrypted, off-server), restore rehearsal, uptime check on `/api/health` and on
  "last successful sync", error alerts to JEXA.
- **Accept.** Restore drill done and written in `docs/runbook.md`; an alert fires when sync stops for 10
  minutes.

### L-03 — Counter materials and training

- **Build.** Finish `08-counter-sop.md` with screenshots; counter sign with QR to `/member/join`;
  training session.
- **Accept.** Each cashier attaches a member and applies a code unaided.

### L-04 — UAT

- **Build.** Checklist covering every flow and failure state in `04-member-app.md` and
  `03-runchise-integration.md`, run on real devices.
- **Accept.** All critical cases pass; owner signs off.

### L-05 — Public launch (M4)

- **Build.** Follow "Launch day" in `docs/waitlist-resend.md`: broadcast to the waitlist; switch the site's
  membership button and card copy to `/member/join`; remove the waitlist route afterwards. Watch member
  share and problems daily for two weeks.
- **Accept.** Owner sign-off after two weeks with no unresolved stamp complaints.
