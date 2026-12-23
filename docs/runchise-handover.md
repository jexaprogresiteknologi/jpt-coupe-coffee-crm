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
5. **Earn rule** (needs the owner, O1): set it on `/admin/settings`, or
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

## Optional switches, all off

Try each one on the live account before leaving it on. All are built against a fake Runchise only.

| Setting | What it does | Check first |
|---|---|---|
| `RUNCHISE_PUSH_CUSTOMERS=true` | Sends changed name, email and phone to the member's customer record | That an update does not clear other fields |
| `RUNCHISE_SHOW_LEVEL=true` | With the above: adds "[Gold]" to the name so the till shows it | That the name shows where the cashier looks |
| `RUNCHISE_WEBHOOK_TOKEN` | Runchise posts to `/api/webhooks/runchise/<token>`; the sale is read again through the API | How to register a webhook (S-05) |
| Settings page: codes entered "in the Runchise cashier app" | Reward codes become POS promo codes | S-04, below |

**Reward codes in the till (S-04).** Create a test POS promo, then
`node dist/cli/runchise-check.js --write-test --promo-id <id>` creates one code and deactivates it (the
only step that writes). Then use a real code on a small sale and check that the stored sale's
`applied_promo_codes` contains the code text: the CRM recognises a used code that way. Put the promo id
on each reward in `/admin/rewards`. Still open: a line paid with a reward should not earn a stamp, and
that is not handled.

## Watching it

`/admin/integration` shows each job's last success and failure and has a read-only connection test.
Things that need a person are on `/admin/problems`. Partial refunds are not reversed automatically; they
appear there.

## If the check fails

Field names live in `src/crm/runchise/api.ts`; the ones marked "assumed" are the likely mismatches. The
phone formats are in `src/crm/members/phone.ts`. Fix, run `npm test`, check again.
