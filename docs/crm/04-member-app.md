# 04 — Member area

Lives at `coupecoffee.id/member`, inside this Next.js app, in the same look as the site (the steel
card, walnut and lime colours, Georgia-style headings, mono labels). Built mobile-first: most members
open it at the counter. Installable as a PWA so it can sit on the home screen. Language: English UI
like the current site, with Indonesian for the counter-facing parts where it helps
(owner decides O6).

## Screens

**As built (23 Dec 2026):** `/member`, `/member/rewards` (the open code with a countdown sits on the
same page), `/member/levels`, `/member/history`, `/member/profile` (name, marketing consents, delete
account). Purchases, amounts and redeeming are hidden until the phone number is confirmed (ADR 0008).
Outside the member area: `/terms` and `/privacy` (drafts) and `/unsubscribe`. Not built: QR (waits for
S-03), PWA manifest, self-service change of email or phone.

| Route | Screen | Content |
|---|---|---|
| `/member/join` | Register | Name, email, WhatsApp number, birthday (day and month, optional), consent checkboxes, link to privacy notice |
| `/member/login` | Sign in | Email → 6-digit code |
| `/member` | Card | The steel card with the member's real stamps and number; QR; phone number in large digits under it; "N more for a free drink"; last 3 activities |
| `/member/rewards` | Rewards | Catalog with stamp cost; Redeem button; the open code if there is one |
| `/member/rewards/code` | Open code | Code in large type, its QR, reward name, countdown, "Cancel and return stamps" |
| `/member/history` | History | Ledger rows in plain words: "+2 stamps · Kopi susu, Latte · 14 Dec", "−10 · Free drink", "+1 · Correction by staff: missed scan" |
| `/member/profile` | Profile | Name, email, phone (change needs re-verification), birthday, marketing consents, sign out, delete my account |
| `/member/verify-phone` | Phone check | Shown before the first redemption: send WhatsApp code, enter it |

`LoyaltyCard.tsx` today shows a fixed 7 of 10. The card screen reuses it with real values (stamps,
member number). The marketing page keeps a sample card.

## The QR

- Content: the member's phone number in the exact format Runchise's customer search accepts
  (decided by spike S-03). Nothing else, so a keyboard-style barcode scanner types it straight into
  the search field.
- It is not a secret. Earning for someone else's QR only gives them stamps; spending needs a signed-in
  member and a code.
- Shown with high contrast and screen brightness hint; the number is printed under it for typing.
- Generated in the browser from the number; no image stored.

## Flows

### Register

*As built (E-01, partly):* one screen in two steps. Step 1 is the details form and consents; "Send my code"
emails a code to any address (the answer never says whether the address is already a member). Step 2 asks
for the code and creates the member, signs them in and lands on `/member`. The code is only spent once the
member exists, so a taken phone number can be fixed without asking for another code. An email that already
has a membership gets "Please sign in instead" with a link; nothing is merged. A member starts unlinked
(`runchise_customer_id` null) and the card says "Your card will be ready at the counter shortly".
The welcome email (E-06) and the Runchise find/create/link (E-01, after F-02) are not built yet.

Original design:

1. Form validated on the server (same honeypot and rate limit approach as the waitlist route).
2. Email code sent. Same message whether or not the email exists, so the form can't be used to check
   who is a member.
3. Code verified → member created → Runchise customer linked (see `03-runchise-integration.md`) →
   welcome email → lands on the card.
4. Email or phone already used by another member → explain and offer sign-in; never merge silently.

### Redeem

1. Tap Redeem. If the phone is not verified, go to the phone check first.
2. Confirm sheet: "Use 10 stamps for Free drink? The code works for 15 minutes."
3. Code screen. Show it to the cashier.
4. After the sale syncs (up to about a minute), the screen changes to "Enjoy!" and history shows it.
5. Expiry or cancel → stamps return; history shows "Code expired, stamps returned".

### Delete my account

Confirm with an email code, then follow `07-privacy.md`. The Runchise customer record is not deleted
automatically (it belongs to the cafe's sales history); the owner is told in admin so they can
remove it in Runchise if the member asks.

## States to design

- Not linked to Runchise yet: card works, small note "Your card will be ready at the counter shortly".
- Balance below zero after a void: show 0 on the card and the reason in history.
- Runchise or our sync down: card shows the last known stamps with "Updated 10 min ago".
- Open code exists: card shows a banner linking to it.

## Accessibility and performance

- Text at least 16px for body; QR at least 220px wide; tap targets 44px.
- The card page must load fast on a mid-range Android phone on 4G: no animation library needed for
  the member area; reuse the site's fonts.
- No member data in URLs or query strings.
