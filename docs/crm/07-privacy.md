# 07 — Personal data and privacy

This is a working checklist, not legal advice. Have someone qualified review the privacy notice and
the agreement between Coupé and JEXA before launch (task L-01).

## Legal context (as of December 2026, verify before launch)

- Indonesia's Personal Data Protection Law (UU 27/2022, "UU PDP") applies to the member data.
- Its implementing regulation, PP 33/2026, was set on 16 July 2026 and takes effect six months after
  promulgation, so around the CRM's launch.
- The independent supervisory agency had not been formed by late 2026; Komdigi was carrying out the
  function in the meantime. Reported administrative fines go up to 2% of annual revenue.

## Who is who

- **Coupé** decides why and how member data is used: the *controller*.
- **JEXA** builds and hosts the system on Coupé's behalf: the *processor*. Put this in a short
  written agreement (what JEXA may do with the data, security, breach notice, deletion at the end of
  the contract).
- **Sub-processors:** Runchise (customer records in the POS), Resend (email, US-based), Meta (WhatsApp),
  Cloudflare (traffic to the site). List them in the privacy notice.

## What is collected and why

| Data | Why | Kept |
|---|---|---|
| Name | Greeting, cashier recognition | While a member |
| Email | Sign-in, notices | While a member |
| WhatsApp number | Identify at the counter; Runchise link; phone code | While a member |
| Birthday (day, month, optional) | Birthday reward | While a member |
| Purchases: date, amount, items | Stamps, level, history shown to the member and staff | Owner decides (O8) |
| Cashier name on a sale (staff) | Reports by cashier | As long as the sale |
| Sales linked to the member (items, time, amount) | Stamps, history, reports | As long as Coupé keeps sales records (owner decides O8) |
| Consents and their wording version | Proof of consent | While a member, plus the retention period |

Not collected: year of birth, gender, address, ID numbers, location.

## Consent at registration

- Separate, unticked checkboxes:
  1. "I agree to the program terms and privacy notice" (required to join).
  2. "Send me offers and news by email" (optional).
  3. "Send me offers and news by WhatsApp" (optional).
- Privacy notice in Bahasa Indonesia, linked from the form and the footer.
- Store which notice version each member accepted.

## Member rights, in the product

| Right | How |
|---|---|
| See their data | Profile and history screens; full export on request through admin (JSON) |
| Correct it | Profile screen |
| Withdraw marketing consent | Profile toggles; unsubscribe link |
| Delete | "Delete my account" in profile, or the owner on request. Clears name, email, phone, birthday; keeps anonymous ledger rows so totals still add up; revokes sessions; cancels open codes |

The Runchise customer record is Coupé's POS data; deleting it is the owner's action in Runchise when
the member asks.

## As built (23 Dec 2026)

- Consents: `consent_events`, one row per choice and change. Current wording version
  `draft-2026-12-23`; the texts at `/terms` and `/privacy` are **drafts** with open points in brackets.
- Export: owner, from the member's page (JSON). Delete: owner from the member's page, or the member from
  their profile with an emailed code. Both erase the personal fields, sessions, codes and queued messages.
- Deactivating the Runchise customer on deletion is offered when the connection is on (unverified).
- Unconfirmed phone numbers show no purchases (ADR 0008).

## Security measures

- Database not reachable from the internet; only through the app containers.
- Secrets only in the server `.env`; nothing personal in logs (log member ids, not phones or emails).
- Admin access by named accounts only, audited.
- Encrypted nightly backups kept off the server, with a tested restore (L-02).
- Breach: owner notified the same day by JEXA; follow the notice duties in the law.

## Waitlist

The existing waitlist emails stay in Resend and are not imported. They receive one announcement, as
already documented in `docs/waitlist-resend.md`.
