# 0007 — Loyalty levels by spend

Date: 2026-12-22. Status: accepted (project lead). Answers proposal 001.

## Decision

- Four levels: Bronze, Silver, Gold, Platinum.
- A member's level follows rupiah spent in the last 365 days: completed sales, after discounts, less
  refunds. It can drop as old purchases leave the window.
- Stamps stay, as the secondary reward.
- Thresholds and benefits are owner settings (`settings.tiers`, edited at `/admin/levels`). Until saved,
  placeholders apply: Rp 0 / 500,000 / 1,500,000 / 3,000,000 and benefits marked "Placeholder".

## Consequences

- The level is computed when read, from `runchise_sales`; nothing is stored per member.
- Only sales with the member attached count, from when the Runchise sync is switched on.
- **To verify with the live API:** that `total_sales` is after discounts and before refunds. If it is
  already net of refunds, refunds are taken off twice.
- Benefits are text only. Nothing is granted or checked at the counter yet.
- Replaces growth item G-05 (which proposed visits over 90 days).
