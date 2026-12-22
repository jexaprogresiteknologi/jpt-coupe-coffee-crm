# The Regulars CRM — roadmap

Design: `docs/crm/00-overview.md` to `08-counter-sop.md`. Rules for coding agents: `CLAUDE.md`.
Progress: `STATUS.md`.

## Phases

| Phase | Outcome | File | Can start | Rough length |
|---|---|---|---|---|
| 0 Spike and decisions | Runchise behaviour confirmed on the live account; owner decisions made; WhatsApp verification started | `phase-0-spike.md` | Now | 1 week |
| 1 Foundation | Database, Runchise client, ledger, sign-in, admin sign-in | `phase-1-to-4.md` | After S-01, S-02 | 2 weeks |
| 2 Earn | Members register, see their card and QR, and earn stamps from real sales | `phase-1-to-4.md` | After Phase 1 | 2 weeks |
| 3 Redeem | Rewards, codes, phone verification, history | `phase-1-to-4.md` | After Phase 2 and S-04 | 2 weeks |
| 4 Admin and launch | Owner screens and reports, privacy, SOP, UAT, staff pilot, public launch | `phase-1-to-4.md` | After Phase 3 | 2 weeks |
| 5 Growth | WhatsApp notices, birthday, win-back, referral, Wallet passes | `phase-5-growth.md` | After 4 weeks live | ongoing |

About 9 weeks from the start of Phase 1 to public launch, for one developer, if the spike shows no
blocker. Phases 2 and 3 can overlap once the ledger exists.

## Milestones

| Milestone | Meaning |
|---|---|
| M1 Spike done | Every Phase 0 question has a written answer in `spike-results.md`; design updated where needed |
| M2 Earning live (staff) | Staff and friends earn real stamps from real bills for a week with no missed or doubled stamp |
| M3 Redemption live (staff) | Codes work at the counter; expiry returns stamps |
| M4 Public launch | Waitlist invited; website switched from waitlist to registration |

## Gates

At the end of each phase, a fresh review session (not the one that wrote the code) checks:

1. Every **Accept** line in the phase, re-run.
2. Ledger invariants hold on the test data: no duplicate source keys; balances equal sum of rows;
   report reconciliation tests pass.
3. No money or stamps handled as floating point.
4. No personal data in logs.
5. Docs match behaviour; changed decisions have an ADR.

## Decisions needed from the owner

| # | Decision | Needed by | Proposed default |
|---|---|---|---|
| O1 | Earn rule: what earns a stamp, minimum price, caps, stamps per card, first rewards | E-03 | 1 stamp per drink ≥ Rp 15,000; max 4 per bill, 8 per day; 10 stamps = 1 free drink |
| O2 | Switch off Runchise's own point earning and point redemption at the counter | Launch | Yes |
| O3 | Phone verification by WhatsApp before first redemption | R-02 | Yes; if Meta approval is late, launch earning first and open redemption when it lands |
| O4 | Do stamps expire? | R-01 | After 6 months with no visit |
| O5 | Existing Runchise points or pre-launch sales: convert to opening stamps? | E-05 | No conversion; 1 welcome stamp on first visit instead |
| O6 | Member area language | E-02 | English like the site, Indonesian for counter messages |
| O7 | Resend plan for launch volume | L-01 | Upgrade if more than 100 emails/day are expected |
| O8 | How long sales linked to members are kept | L-01 | Same as the cafe's own sales records |
| O9 | Who on Coupé's side owns the Meta business account and the Runchise API key | S-01, S-07 | The owner |
| O10 | Level thresholds, what each level gives, and how staff give it at the counter | Launch | Rp 0 / 500,000 / 1,500,000 / 3,000,000 (placeholders in the code) |

## Risks

| Risk | Mitigation |
|---|---|
| A Runchise sale does not carry the customer id | Found in S-02 before any build. Fallback in `phase-0-spike.md` |
| Cashiers forget to attach members | "Member share by cashier" report; counter sign; SOP; small staff incentive (owner's choice) |
| Promo codes can't be made or read back as needed | Found in S-04. Fallback: cashier enters code in a small CRM page that marks it used, then applies a fixed promo |
| Runchise API changes without notice | All calls in one client module with schema validation; sync problems surface in admin; contract fixtures from the spike |
| 60 requests/minute limit | Own key, limiter at 50/min, cursor-based paging |
| Meta approval delay | Started in week 0; email works for everything except the phone code |
| Double stamps or lost stamps | Unique ledger keys; tests replay the same sales twice; nightly reconciliation |
| Personal data mishandled | `07-privacy.md`; review before launch |
