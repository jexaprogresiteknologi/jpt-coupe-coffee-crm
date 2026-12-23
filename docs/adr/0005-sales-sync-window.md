# 0005 — Sales sync re-reads a two-day window

Date: 2026-12-22. Status: accepted, to be revisited after spike S-02.

## Context

`docs/crm/03-runchise-integration.md` planned a stored forward cursor (`last_id`). The API summary does
not say in which order `sale_transactions/summaries` pages. If it is newest first, a forward cursor
silently misses sales.

## Decision

Each run reads all of today's and yesterday's sales, paging with `last_id` until a page brings nothing
new. The ledger's unique key makes each sale earn once. Runs every 60 seconds.

## Consequences

- Works whatever the order. Late member links and same-day voids are caught.
- More calls: about one per 100 sales per run, plus one. At 500 sales a day that is about 11 a minute, inside the 50.
- The window is two days: after an outage longer than that, older sales are not read. Revisit, with the
  real ordering known, if that matters.

## Update, 23 December 2026

- After an outage the sync starts from the day before its last success (at most 60 days back), in
  windows of at most 7 days, saving progress window by window. The void check does the same.
- A job every 6 hours re-reads the last 7 days, for refunds made after the two-day window. A refund on a
  sale older than 7 days is still missed; the nightly totals check is what would show it.
