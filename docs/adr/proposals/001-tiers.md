# Proposal 001 — Loyalty levels (tiers)

Date: 2026-12-22. Status: **decided 2026-12-22, see ADR 0007** (option A: levels on top of stamps, by spend).

## What changed

The design (`docs/crm/`) is a stamp card: earn stamps, trade a full card for a reward. Tiers appear only
as growth item G-05. The project lead has said loyalty accumulation is ultimately a level/tier system.

## Questions for the owner

1. What moves a member up: visits, stamps or rupiah spent?
2. Counted over a lifetime, or a recent period (G-05 suggests the last 90 days)? Can a member drop?
3. How many levels, their names and thresholds?
4. What does each level give?
5. Do stamps and redeemable rewards stay alongside levels, or do levels replace them?

## Options

| Option | Change to what is built |
|---|---|
| A. Stamps and rewards stay; levels sit on top | Smallest: a level computed from stored data, plus settings and screens |
| B. Levels replace redeemable stamps | Reward codes (R-01 to R-05) change or go; the member card is redesigned |
| C. One points total sets the level and can also be spent | Earn rule in points; level counts earned, never reduced by spending |

## Already in place

Each synced sale is stored with member, time, total spend, lines and stamps earned, and the ledger keeps
every earn. Levels by visits, stamps or spend can be computed from that, **for sales since the sync was
switched on**. Nothing about levels is built until the questions are answered, and E-02 (card) and
R-01 (rewards) should wait for them.
