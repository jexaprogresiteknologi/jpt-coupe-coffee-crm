# 0008 — Confirming a member's phone number

Date: 2026-12-23. Status: accepted (default chosen by the implementer; the project lead may change it).

## Context

Registration proves the email address only. Anyone could join with someone else's number, be linked to
that person's Runchise customer and read their purchases.

## Decision

- Until `members.phone_verified_at` is set, a member sees their level and stamp balance but no purchases,
  amounts or stamp history, and cannot redeem.
- The member sends the cafe a WhatsApp message with a short code (derived from member and number), or
  shows it at the counter. Staff or a cashier check it came from that number and confirm.
- An owner can delete an unconfirmed account whose number belongs to someone else.

## Consequences

Free and needs no Meta approval, but someone must watch the cafe's WhatsApp. An automatic WhatsApp code
(task R-02) would set the same column.
