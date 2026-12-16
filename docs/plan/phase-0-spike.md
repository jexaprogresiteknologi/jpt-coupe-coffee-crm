# Phase 0 — Spike and decisions

Goal: answer every question the design depends on, against Coupé's **live** Runchise account, before
any CRM code is written. No production code in this phase; throwaway scripts or Postman only, kept out
of `src/`. Write each result in `spike-results.md` with the date, what was sent, what came back
(with personal data removed) and what it means for the design.

Safety: start with read-only calls. Anything that writes to Runchise (creating a customer, a promo, a
code) is done with test data named `TEST – CRM`, during a quiet hour, with the owner's agreement, and
cleaned up afterwards.

## S-01 — API access

- **Do.** Owner creates a Runchise API key used only by the CRM (O9). Store it in a password manager,
  never in the repository. Call `GET /locations` and `GET /sub_brands`.
- **Accept.** The outlet's `location_id` is known. The auth header format is confirmed (with or without
  `Bearer`). The rate limit message on the 61st call in a minute is recorded.

## S-02 — Does a sale carry the customer?

- **Do.** At the counter, make a small real sale with a test customer attached. Then read it with
  `GET /sale_transactions/:id`, `GET /sale_transactions?customer_id=…` and
  `GET /sale_transactions/summaries?show_sale_details=true`.
- **Accept.** Written answer: which field holds the customer's id (or phone) on each of the three
  responses; whether `sale_detail_transactions` has product id and category id per line; what a voided
  and a refunded sale look like.
- **If the summaries response has no customer id:** check whether `GET /sale_transactions?customer_id`
  can be used per active member within the rate budget (probably not beyond a few hundred members).
  Second fallback: the cashier opens a small CRM page on the counter tablet, scans the member and types
  the receipt number. Write an ADR choosing one before Phase 2.

## S-03 — Attaching a member at the counter

- **Do.** On the cashier device with the cashier: open the customer field on a new bill; try typing the
  phone as `0812…`, `812…` and `+62812…`; try a keyboard-mode barcode scanner (USB or Bluetooth, about
  Rp 200–400k) reading a QR that contains each format. Time each attempt. Try the Runchise kiosk if Coupé
  uses one.
- **Accept.** The phone format that finds the customer is known; whether a scanner works is known; the
  number of taps and seconds per attach is recorded; screenshots for the SOP (`08-counter-sop.md`).

## S-04 — Promo codes round trip

- **Do.** Owner creates a POS promo `TEST – CRM reward` (fixed discount, small amount) in Runchise, or
  JEXA creates it through `POST /promos` with the owner present. Generate two codes through
  `POST /promos/:id/promo_codes` with `source: "array"` and `maximum_usage: 1`. Use one at the counter
  on a real small sale. Try the same code again. Deactivate the second through the API and try it.
- **Accept.** Written answers: how a cashier enters a code; whether a code can be single use; whether
  the sale's `applied_promos` shows the code string, the code id or only the promo; whether a
  deactivated code is refused; how to find a code's id after creating it; whether a product-level "free
  drink" promo can be made for codes, or only an amount discount.

## S-05 — Webhooks

- **Do.** Ask Runchise support (email or WhatsApp) how to register a webhook URL for sale-transaction
  events, whether those webhooks are signed, and whether they retry.
- **Accept.** Their answer is recorded. If webhooks are not available to Coupé's plan, the re-check job
  in `03-runchise-integration.md` is the only void detection, and that is fine.

## S-06 — Current loyalty state

- **Do.** In the Runchise dashboard with the owner: is the loyalty feature on? What is the earn rule? How
  many customers exist and how many have points? Is point redemption used at the counter today?
  `GET /loyalties` and `GET /customers?item_per_page=1` for counts.
- **Accept.** Facts recorded; owner decides O2 and O5.

## S-07 — WhatsApp Business setup

- **Do.** With the owner: decide which phone number the WhatsApp Business account uses (a number
  already on the WhatsApp app must be migrated or a new one used); start Meta business verification; or
  choose a BSP and start through them. Draft the authentication template for the phone code.
- **Accept.** Verification submitted; expected timeline written down. This runs in the background
  through Phases 1–3.

## S-08 — Owner decisions

- **Do.** One meeting with the owner using `ROADMAP.md` decisions O1–O9, the screens in
  `04-member-app.md` (show the mock-up) and the costs in `06-messaging.md`.
- **Accept.** Each decision is written in `ROADMAP.md` as decided, with the date.

## S-09 — Update the design

- **Do.** Fold the answers into `docs/crm/*` and the task list. Anything that changes a decision gets an
  ADR in `docs/adr/`.
- **Accept.** No "(spike)" marker left in `03-runchise-integration.md` without an answer.
