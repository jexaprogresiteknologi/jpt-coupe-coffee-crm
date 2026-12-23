# 06 — Messaging

## Channels

| Channel | When | Provider | Status |
|---|---|---|---|
| Email | From launch | Resend, domain `coupecoffee.id` already verified (see `docs/waitlist-resend.md`) | Ready |
| WhatsApp | Phone verification (Phase 3), then notices and campaigns (Phase 5) | Meta WhatsApp Cloud API, directly or through a BSP | Needs Meta business verification and template approval; start in Phase 0 (task S-07) |

All messages go through the `messages` table and are sent by the worker, never from a request
handler. A failed send is retried with backoff and never blocks earning or redeeming.

**As built (23 Dec 2026, ADR 0010):** welcome, stamps added (with "enough for a reward"), reward used,
code expired, level up and level about to drop, plus the sign-in and account-deletion codes. Not built:
phone code by WhatsApp, birthday email, campaigns.

## Messages in v1

| Template | Type | Channel | Trigger | Needs marketing consent |
|---|---|---|---|---|
| Sign-in code | Transactional | Email | Login, register | No |
| Phone code | Authentication | WhatsApp | First redemption, phone change | No |
| Welcome | Transactional | Email | Registered | No |
| Stamps added | Transactional | Email | Sale synced with stamps. At most one per member per day, combined | No |
| Reward ready | Transactional | Email | Balance reaches a reward's cost | No |
| Code used / expired | Transactional | Email | Code redeemed or expired | No |
| Birthday | Marketing | Email | Birthday month, first day, if the owner enables a birthday reward | Yes |

Later (Phase 5): win-back, campaign broadcasts, WhatsApp versions of the notices.

## Limits and costs to check before launch

- **Resend.** The current setup is on the free tier, which the waitlist doc notes as about 3,000
  emails a month and 100 a day (verify on Resend's pricing page). "Stamps added" plus sign-in codes can
  pass 100 on a busy day. Decide in O7: upgrade the Resend plan before launch, or send "stamps added"
  only as a daily digest. Sign-in codes must always get through, so they have priority in the queue.
- **WhatsApp.** Meta charges per delivered template message, by category, priced per country. Rates
  for Indonesia as of late 2026 were roughly Rp 586 per marketing message and Rp 357 per utility or
  authentication message, plus 11% VAT, and service replies became billable after the first 1,000 a
  month from 1 October 2026. Check Meta's current rate card before quoting the owner.
  At those rates 1,000 phone codes cost about Rp 400,000 including VAT.

## Rules

- Transactional messages go to every member. Marketing messages only to members with the matching
  consent (`marketing_email_ok`, `marketing_wa_ok`), and every marketing email has an unsubscribe link
  that clears the consent.
- No message is sent between 21:00 and 08:00 outlet time, except sign-in and phone codes.
- Messages are written in templates in `src/crm/messaging/templates`, with the brand text, not in
  business logic.
- Never put a sign-in code or a reward code in a marketing message.
