# 0006 — Backup sales sync, by member

Date: 2026-12-22. Status: accepted; used only if spike S-02 shows that sales carry no customer id.

## Context

The API summary lists only `customer_name` on a sale, and `customer_id` as a filter on
`GET /sale_transactions`. Neither is verified.

## Decision

`RUNCHISE_SYNC_MODE=by_member` replaces the all-sales sync. Each run takes the 25 linked members who
have waited longest and reads their sales of the last 7 days. Before that it asks for a customer who
cannot exist; if anything is returned the filter is being ignored and nothing is read or awarded.
Lists without item lines are completed by reading the sale once.

## Consequences

- About 25 members a minute: a round takes 20 minutes at 500 members, 80 at 2,000. Stamps are that late.
- A round longer than 7 days (about 250,000 members) would miss sales; not a concern here.
- One call per member per round, plus one per new sale if lists have no lines.
- Reading a member's sales when they open their card would cut the wait. Not built.
