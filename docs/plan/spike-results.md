# Spike results (Phase 0)

Fill one section per task in `phase-0-spike.md`. Remove personal data from every example. Keep raw
responses (anonymised) in `docs/plan/spike-fixtures/` for use as test fixtures in F-02.

## S-01 — API access
- Date / by:
- Location id:
- Auth header format:
- Rate limit response:

## S-02 — Does a sale carry the customer?
- Customer field on `GET /sale_transactions/:id`:
- Customer field on `GET /sale_transactions?customer_id=`:
- Customer field on `GET /sale_transactions/summaries`:
- Per-line product id / category id:
- Void looks like:
- Refund looks like:
- Consequence for the design:

## S-03 — Attaching a member at the counter
- Phone format that matches:
- Barcode scanner works (model):
- Taps and seconds per attach:
- Screenshots saved at:

## S-04 — Promo codes round trip
- How the cashier enters a code:
- Single use enforced:
- What `applied_promos` contains:
- Deactivated code refused:
- How to get a code's id after creating it:
- Free-item promo possible:
- Consequence for the design:

## S-05 — Webhooks
- Runchise's answer:

## S-06 — Current loyalty state
- Loyalty feature on / earn rule:
- Customers / with points:
- Redemption used at the counter today:

## S-07 — WhatsApp Business setup
- Number:
- Provider (direct Meta / BSP):
- Submitted on / expected:

## S-08 — Owner decisions
- Meeting date: (decisions themselves go into `ROADMAP.md`)
