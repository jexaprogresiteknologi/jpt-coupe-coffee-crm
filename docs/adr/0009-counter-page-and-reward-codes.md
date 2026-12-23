# 0009 — Counter page, reward codes and benefit limits

Date: 2026-12-23. Status: accepted (counter page chosen by the project lead).

## Context

Members collected stamps and levels, but nothing could be given to them. Whether Runchise promo codes
work at the till is unverified (spike S-04), and Runchise cannot read the CRM's database.

## Decision

- A page in the admin area, `/admin/counter`, for the roles cashier, staff and owner: look a member up,
  confirm their number, hand over a level benefit, take a reward code.
- A new role, **cashier**, that opens only that page.
- Reward codes hold the stamps when opened and last 15 minutes (setting). The method is stored on each
  code: `counter` (live) or `runchise_promo` (built, off, unverified). A promo code is deactivated in
  Runchise and checked for use before its stamps are released.
- A benefit has a limit: information only, every visit, once a month, or once in the birthday month.
  A unique key on `benefit_uses` enforces it.
- A benefit's id comes from its wording and limit, and is kept when the wording is edited.

## Consequences

The till needs a phone or tablet signed in next to the Runchise screen. Changing to `runchise_promo`
is a setting once S-04 passes; it still has to be decided how lines paid with a reward are excluded
from earning.
