# Connecting Runchise

The connection is built but **has never run against the live Runchise account**. It was written from a
second-hand summary of their API (`runchise-api-reference.md`). Filling in the key is the first step,
not the last: the check below says whether the assumptions hold.

## Switches (server `.env`)

| Variable | What it does |
|---|---|
| `RUNCHISE_API_KEY` | A key made for the CRM only. Sent as the `Authorization` header exactly as written. |
| `RUNCHISE_LOCATION_ID` | The outlet. The check lists the ids. |
| `RUNCHISE_ENABLED` | Empty: the CRM never writes to Runchise and awards nothing. `true`: it does. |
| `RUNCHISE_SYNC_MODE` | Leave empty. `by_member` only if the check says so (below). |

With the variables empty the site, sign-up and admin work as before.

## Steps

Commands are for the server; in development use `npm run runchise:check` and `npm run earn-rule`.

1. **Key** (needs the owner). Set `RUNCHISE_API_KEY`, then:
   `docker compose run --rm worker node dist/cli/runchise-check.js`
   It reads only. It lists outlets and product categories.
2. **Location.** Set `RUNCHISE_LOCATION_ID`.
3. **Test sale** (needs a person at the counter). Create a test customer in Runchise, attach it to a
   small real sale, then:
   `docker compose run --rm worker node dist/cli/runchise-check.js --phone <test number> --sale <sale id>`
   Every step must say OK. **If sales carry no customer id** but step 6 says the filter works, set
   `RUNCHISE_SYNC_MODE=by_member`: sales are then read member by member, and stamps arrive later (about
   20 minutes per round at 500 members, ADR 0006). If neither works, stop: see `plan/phase-0-spike.md`,
   S-02.
4. **Counter** (needs a person). Can the cashier attach a customer by typing or scanning the phone
   number? Record it under S-03 in `plan/spike-results.md`.
5. **Earn rule** (needs the owner, O1; see also `adr/proposals/001-tiers.md`):
   `docker compose run --rm worker node dist/cli/earn-rule.js --categories <ids> --per-drink <n> --min-price <rupiah> --max-per-bill <n> --daily-cap <n>`
   Without a rule, sales are recorded and nothing is earned.
6. **Switch on.** Set `RUNCHISE_ENABLED=true`, then `docker compose up -d`.
7. **Verify with one test member.** Join on the site with the test number, buy a drink with that
   customer attached, and within two minutes the member page shows the stamp. Then void the sale and
   check the stamp goes away.

Also compare one refunded and one discounted sale with `total_sales`: member levels count
`total_sales` less `total_refund` (ADR 0007).

## What happens when switched on

- New members are linked to a Runchise customer by phone, or created there. Their name, phone and email
  go to Runchise: the privacy notice (L-01) must say so.
- Sales are read every minute (in `by_member` mode, about 25 members a minute), voids of the last 7
  days every 15 minutes.
- Sales made before the first run never earn.
- Calls are limited to 50 a minute in total.

## Not built

- Reward codes and redeeming (R-01 to R-05). The create and deactivate calls exist; nothing uses them.
- A screen for problems that need a person (A-02). For now:
  `docker compose exec db psql -U crm_owner -d crm -c "select kind, ref, created_at from sync_problems where resolved_at is null"`
- Partial refunds are not reversed automatically; they appear as `refund_needs_review`.
- Webhooks (S-05).
- Tiers.

## If the check fails

Field names live in `src/crm/runchise/api.ts`; the ones marked "assumed" are the likely mismatches. The
phone formats are in `src/crm/members/phone.ts`. Fix, run `npm test`, check again.
