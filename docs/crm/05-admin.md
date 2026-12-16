# 05 — Admin area

Lives at `coupecoffee.id/admin`. For the owner and up to a few trusted staff. Desktop and tablet
first, usable on a phone. Sign-in by email code, only for addresses in `admin_users`.

## Permissions

| Action | owner | staff |
|---|---|---|
| Find members, see card and history | ✓ | ✓ |
| Add or remove stamps (reason required) | ✓ | ✓, up to 5 per action (setting) |
| Block or unblock a member | ✓ | |
| Resolve sync problems | ✓ | ✓ |
| Rewards, earn rule, settings | ✓ | |
| Reports, CSV export | ✓ | |
| Admin users | ✓ | |
| Delete a member's data on request | ✓ | |

Every action is written to `audit_log`.

## Screens

| Route | Screen | Content |
|---|---|---|
| `/admin` | Today | New members today/this week; stamps given today; rewards redeemed today; open codes; sync status (last successful sync, minutes ago); open problems count |
| `/admin/members` | Members | Search by name, phone, email, member no.; columns: name, phone, stamps, visits (30 days), last visit, joined |
| `/admin/members/:id` | Member | Profile, consents, Runchise link (with "relink" for problems), ledger with filters, recent sales, open code, actions: adjust stamps, block, delete data |
| `/admin/rewards` | Rewards | List, create, edit: name, stamp cost, Runchise promo id (with a "check promo" button that reads it from Runchise), active |
| `/admin/problems` | Sync problems | Unknown/duplicate customers, failed links, code anomalies, reconciliation differences; resolve with a note |
| `/admin/reports` | Reports | See below; date range; CSV export |
| `/admin/settings` | Settings | Earn rule (qualifying categories picked from Runchise, minimum price, caps), code lifetime, stamp expiry, timezone, Runchise location |
| `/admin/users` | Admin users | Invite by email, role, deactivate |
| `/admin/audit` | Audit log | Who did what, filterable |

## Reports (v1)

All by business date in the outlet timezone. Figures come from our tables (`runchise_sales`,
`stamp_ledger`, `members`), never recalculated from guesses.

| Report | What it answers |
|---|---|
| Members | New members per day/week; total active |
| Member share | Share of Runchise sales that had a member attached, per day. The main health number: if it is low, cashiers are not scanning |
| Return rate | Of members who visited in a period, how many came back within 14 and 30 days |
| Visit frequency | Average visits per member per month, members vs. all customers with a Runchise customer attached |
| Stamps | Earned, reversed, redeemed, adjusted, outstanding (liability) |
| Rewards | Codes opened, redeemed, expired; redemption rate; estimated cost (reward value from the promo) |
| By cashier | Member share per cashier (from `cashier_employee_fullname` on the sale), to see who needs a reminder |

Reconciliation that must hold, tested automatically: for any range, sum of ledger deltas by kind
equals the stamps totals in the Stamps report; outstanding stamps equals the sum of member balances.

## Stamp adjustment rules

- Reason chosen from a list (missed scan, wrong member, complaint, test, other) plus free text.
- Shows the member's new balance before saving.
- Staff limit per action (setting); owner unlimited.
- Never edits an existing row: always a new `adjust` row.
