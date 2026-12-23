# 05 — Admin area

Lives at `coupecoffee.id/admin`. For the owner and up to a few trusted staff. Desktop and tablet
first, usable on a phone. Sign-in by email code, only for addresses in `admin_users`.

**As built (23 Dec 2026, ADRs 0008-0011):** overview with warnings, `/admin/counter` (cashier and up),
members (search, filter, detail: edit, confirm number, stamp correction, Runchise link, export, delete,
block), levels with benefit limits, rewards, problems, reports with CSV, connections (Runchise and
email), settings, admin users (add, role, switch off) and the audit log. Laid out for desktop with a
sidebar. Not built: a "check promo" button on rewards, stamp expiry settings, timezone and location in
settings (set in the database or `.env`), audit log filtering.

## Signing in and first setup

- Sign-in is an email code, like members, but only for addresses in `admin_users` with `active`:
  `/admin/login`, backed by `/api/auth/admin/request-code`, `/verify` and `/logout`. The session cookie
  `rg_admin` lasts 12 hours and is not renewed. Member and admin sessions are separate: a member session
  never opens `/admin`. Deactivating an admin ends their access on the next request.
- The first owner is created from the command line, once:
  `npm run admin:create-owner -- you@example.com "Your Name" --org-slug <slug> --org-name "<name>"`
  (in Docker: `docker compose run --rm worker node dist/cli/create-owner.js …`). The org flags are only
  needed while no organisation exists. Running it again restores that address as an active owner.
- `src/proxy.ts` redirects visitors without the admin cookie to the sign-in page (a real 307). The real
  check is `requireAdmin()` in every page and layout (`src/lib/admin-auth.ts`). With Cache Components
  the page shell streams first, so a signed-in staff member who opens an owner page gets a not-found
  screen with HTTP 200, and no owner data is sent.
- Every admin write goes through `performAdminAction` (`src/crm/admin/audit.ts`): the change and its
  `audit_log` row are one transaction. Sign-ins are audited too (`admin.sign_in`).

## Permissions

| Action | owner | staff | cashier |
|---|---|---|---|
| Counter page: look up, confirm a number, give a benefit, take a code | ✓ | ✓ | ✓ |
| Overview, members, card and history | ✓ | ✓ | |
| Add or remove stamps (reason required) | ✓ | ✓, up to a set limit | |
| Change a name or birthday | ✓ | ✓ | |
| Change an email or phone number, Runchise link | ✓ | | |
| Block, export or delete a member | ✓ | | |
| Problems | ✓ | ✓ | |
| Levels, rewards, settings, reports, connections | ✓ | | |
| Admin users, audit log | ✓ | | |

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
