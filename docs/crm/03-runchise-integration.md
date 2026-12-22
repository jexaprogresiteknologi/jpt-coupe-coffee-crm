# 03 — Runchise integration

Source: `docs/runchise-api-reference.md`, a summary of Runchise's Postman documentation
(https://documenter.getpostman.com/view/32557005/2sA35D5NiP) made on 14 December 2026. It is
second-hand. Every item marked **(spike)** must be confirmed against the live API in Phase 0 before
code depends on it. Record what you find in `docs/plan/spike-results.md`.

**As built (22 Dec 2026, unverified):** `src/crm/runchise` (client), `src/crm/members/link.ts`,
`src/crm/sync/sales.ts`. Differences: sales are re-read over two days, not by cursor (ADR 0005); the
limiter is shared by web and worker through the database; a create (`POST`) is not retried after a
timeout or 5xx; phone search tries `0812…`, `812…` and `+62812…`. A backup reads sales per member if they do not name the customer
(`RUNCHISE_SYNC_MODE=by_member`, ADR 0006). Setup: `docs/runchise-handover.md`.

## Basics

| Item | Value |
|---|---|
| Base URL | `https://api.runchise.com/api/public` |
| Auth | `Authorization: <api key>` (no `Bearer` prefix shown in the docs) **(spike)** |
| Headers | `Accept: application/json`, `Content-Type: application/json`, `X-Locale: en` |
| Rate limit | 60 requests per minute **per API key**, shared by all endpoints |
| Money | Decimal strings (`"25000.0"`). Convert to integer rupiah at the edge, in `src/crm/runchise`, and nowhere else |
| Dates | `YYYY-MM-DD` for customers and sales endpoints |

The CRM gets **its own API key**, used by nothing else, so the 60/minute budget is ours.

### Client rules (`src/crm/runchise`)

- One client module. Every call goes through a token-bucket limiter set to 50/minute, leaving room
  for manual checks.
- On 429: wait and retry with backoff (1s, 2s, 4s… up to 60s). On 5xx and timeouts: retry up to 3
  times. On 4xx other than 429: do not retry; log and raise a `sync_problem` where relevant.
- Request timeout 10 seconds.
- Never log the API key. Log method, path, status and duration.
- Parse responses with a schema validator. An unexpected shape is an error, not a guess.

## Endpoints used

| Purpose | Call | When |
|---|---|---|
| Find customer by phone | `GET /customers?phone_number=…` (or `/locations/:id/customers`) | Registration |
| Create customer | `POST /locations/:location_id/customers` body `{"customer": {name, phone_number, phone_number_country_code: 62, email, dob: null, gender: "unknown"}}` | Registration, when not found |
| Update customer | `PATCH /locations/:location_id/customers/:id` | Member changes name/email |
| Read new sales | `GET /sale_transactions/summaries?location_id=…&last_id=…&show_sale_details=true&show_payments=false&item_per_page=100` | Every 30 s |
| Re-check recent sales | `GET /sale_transactions?start_date=…&end_date=…&status=void&location_id=…` | Every 15 min, last 7 days |
| One sale | `GET /sale_transactions/:id` | When a void/refund is suspected |
| Daily totals | `GET /sale_transactions/summary?location_id=…&start_date=…&end_date=…` | Nightly reconciliation |
| Create a reward code | `POST /promos/:promo_id/promo_codes` body `{"source": "array", "promo_codes": [{"code": "RG-7K4Q9M", "maximum_usage": 1}]}` | Member opens a reward |
| Deactivate a code | `PATCH /promos/:promo_id/promo_codes/:promo_code_id/deactivate` | Code expires or member cancels |
| List codes | `GET /promos/:promo_id/promo_codes?keyword=…` | Look up the id of a code we created **(spike)** |
| Products, categories | `GET /products?location_id=…`, `GET /product_categories` | Admin: choose which items earn |
| Locations | `GET /locations` | Setup only |

**Not used:** `adjust_point`, `/customer_point/*`, `GET /loyalties` (Runchise's own points; see D2),
deposits, procurement, reservations, food integrations.

## Linking a member to Runchise

Phone numbers are normalised to E.164 (`+6281234567890`) for our database. What Runchise stores and
searches is **(spike)**: test `0812…`, `812…` and `+62812…` against a known customer and record which
form returns a match. `src/crm/members` converts our format to Runchise's in one function.

Registration:
1. Search by phone. Exactly one active match → link it (keeps the customer's Runchise history).
2. No match → create, then link.
3. More than one match → link none, create a `sync_problem` (`duplicate_runchise_customer`) and let
   staff choose in admin. The member can still sign in; stamps for that phone wait until linked.
4. Runchise unreachable → create the member unlinked, queue a retry job, show nothing odd to the
   member.

## Earning

### What the cashier does

Attach the customer to the bill in Runchise before paying: scan the member QR with a barcode scanner
into the customer search field, or type the phone number shown under the QR **(spike S-03)**.

### What the worker does (job `sync-sales`, every 30 s)

1. Call `sale_transactions/summaries` with the stored `last_id` cursor, page by page until empty.
2. For each sale, in one database transaction:
   - Upsert `runchise_sales` (keyed by Runchise sale id).
   - Skip if `status` is not `ok`.
   - Find the customer id on the sale **(spike S-02: confirm a sale returns the customer id or phone,
     not only `customer_name`)**. No customer → no stamps; record it for reports.
   - Find the member by `runchise_customer_id`. Unknown customer → not a member; skip.
   - Count qualifying lines with the earn rule (below), apply caps.
   - Insert `earn +n` into the ledger. The unique key makes a repeat a no-op.
   - Look for our reward codes in `applied_promos` **(spike S-04: confirm the code string or its id is
     there)**; mark matching codes `redeemed` and insert `redeem 0` rows.
   - Queue a "stamps added" message.
3. Save the new `last_id` only after the page is committed.

### Earn rule (setting, owner decides in O1)

Default proposal:

- 1 stamp per qualifying drink line, times quantity.
- A line qualifies when its product category is in the "earns stamps" list chosen in admin, and its
  unit price is at least Rp 15,000 (setting), so add-ons and extra shots do not earn.
- Lines paid with a reward code do not earn.
- Cap: 4 stamps per bill, 8 per member per day (settings).
- Delivery-platform orders (`food_delivery_order` present) do not earn in v1.

All amounts are integers. The rule is a pure function with unit tests, given a sale and settings,
returning the stamp count and the lines that earned.

### Voids and refunds

The summaries cursor only moves forward, so a sale voided an hour after it was synced would be
missed. Two safeguards:

1. **Webhook (preferred).** Runchise documents sale-transaction events `created`, `void`, `refund_n`.
   How to register a URL is not documented **(spike S-05: ask Runchise)**. If available:
   `POST /api/runchise/webhook` stores the event and enqueues a re-check of that sale; the handler
   never trusts the payload for money or stamps, it re-reads the sale through the API. Signing is
   documented only for deposit webhooks, so treat the webhook as a hint.
2. **Re-check job (always on, every 15 min).** List `status=void` sales of the last 7 days (the API's
   maximum range) and any refunds; for each one we earned on, insert `reverse` rows. Voids older
   than 7 days are caught by the nightly reconciliation only if their totals differ, so they become
   a `sync_problem`.

## Rewards and codes

### Setup (owner, once per reward, in Runchise)

Create a POS promo in Runchise for each reward, for example "The Regulars – free drink": fixed
discount of the drink's price, or a product-level discount on the qualifying category **(spike S-04:
confirm a promo usable with codes at the POS can be made, and how the cashier applies a code)**.
Copy its id into the reward in `/admin/rewards`.

### Issue (member taps "Redeem")

1. Check: member active, phone verified, no other open code, enough stamps.
2. In one transaction: create `reward_codes` row `issuing`, insert `hold −cost`.
3. Call Runchise to create the code with `maximum_usage: 1`. Code format: `RG-` + 6 characters from
   `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O, 1/I/L), generated with a cryptographic random source.
4. Success → status `open`, `expires_at` = now + 15 min, store Runchise's code id.
   Failure → status `failed`, insert `release +cost`, show "Try again in a moment".

### Redeem

Seen by the sync worker on a paid sale (see Earning, step 2). The hold already took the stamps, so
the `redeem` row has delta 0 and links the sale.

### Expire (job `expire-codes`, every minute)

For each `open` code past `expires_at`: set `expiring`, call deactivate in Runchise, then insert
`release +cost` and set `expired`. If deactivation fails, retry; **never release stamps while the
code may still work at the counter.** Before releasing, check recent sales for the code once more, in
case it was used just before expiry.

Member cancels an open code: same as expiry, immediately.

## Nightly reconciliation (job `reconcile`, 03:00 outlet time)

For the previous business day:

1. Compare Runchise `sale_transactions/summary` sales count with our `runchise_sales` count. A
   difference → re-fetch that day and raise a `sync_problem` if still different.
2. Every `redeemed` code: its sale exists and is `ok`. Every promo use of our reward promos in
   Runchise: matches one of our codes.
3. Members with negative balance → list in admin.
4. Record the run (counts, duration, problems found).

## Rate budget

Normal load: summaries 2/min, void re-check about 1/min averaged, codes a few per hour, registrations
a few per hour. Well under 50/min. A backfill (first run, or after downtime) pages with
`item_per_page=100` and is throttled by the limiter.

## First run

1. Set the cursor so history before launch earns nothing (owner decides O5 whether to give an opening
   balance instead).
2. If Runchise points already exist for customers, the owner decides (O5) whether to convert them into
   `opening` stamps. Do this once, by a script, with the conversion recorded in the ledger detail.
