# Loyalty waitlist (Resend)

> **Retired on branch `launch/crm-membership`.** That branch removes the waitlist form and
> `/api/waitlist`; the membership section links to `/member/join`. The rest of this file describes the
> waitlist as it ran on `main` and is the launch-day checklist. Before deploying the branch: send the
> broadcast (steps 1-3 below; it is written in the Resend dashboard, not in code). Step 4 is already done
> on the branch; step 5 still needs the `RESEND_SEGMENT_ID` line removed from the server `.env`, then the
> segment and the `coupe-website` key handled in Resend. `RESEND_API_KEY` and `RESEND_FROM` stay: the CRM
> sends its sign-in codes with them.

Until the Coupé CRM is ready, the loyalty program is a waitlist. Visitors leave their name and email on the
membership card, we keep the list in Resend, and when the CRM launches we send **one** email asking them to
register there. Nothing is stored on our server, and nothing is imported into the CRM: people create their own
account from the email.

## How it works

1. A visitor flips the card (**Become a member**) and submits name + email.
2. The form posts to `src/app/api/waitlist/route.ts`.
3. The route validates the input, then calls Resend to:
   - create a contact in the **Loyalty waitlist** segment (`RESEND_SEGMENT_ID`),
   - send a short confirmation email (only if `RESEND_FROM` is set). If that email fails, the signup is
     still saved.
4. The visitor sees "See you soon."

Details worth knowing:

- **Email only.** There is no WhatsApp field. WhatsApp messaging needs a separate paid business API.
- **Same message for repeat signups.** Someone already on the list sees the same success state, so the form can't
  be used to check who is subscribed.
- **Spam protection:** a hidden honeypot field, and a limit of 5 attempts per IP per 10 minutes (in memory, so it
  resets when the container restarts). Behind the Cloudflare tunnel the IP comes from `CF-Connecting-IP`.
- **Without `RESEND_API_KEY`:** development only logs the signup; production returns an error instead of
  pretending to save.
- **Consent wording** on the card: "We'll email you once, when membership opens." The list must only be used for
  that one announcement.

## Configuration

Environment variables (server `.env`, never committed; template in `.env.example`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | yes (production) | Resend API key. Needs **Full access**: "Sending access" can't create contacts. |
| `RESEND_SEGMENT_ID` | recommended | ID of the "Loyalty waitlist" segment, so the launch broadcast can target it. |
| `RESEND_FROM` | for the confirmation email | Sender, currently `"Coupé <no-reply@coupecoffee.id>"`. Keep the quotes. |
| `RESEND_REPLY_TO` | no | Where replies go. Deliberately left unset: it is a true no-reply. |

After changing `.env` on the server: `docker compose --profile tunnel up -d`.

### Resend setup (done)

- Domain `coupecoffee.id` added in Resend and **verified** (SPF, DKIM and return-path records live in the
  domain's DNS; keep a DMARC record too). Don't delete these records, sending stops without them.
- Segment **Loyalty waitlist** created; its ID goes in `RESEND_SEGMENT_ID`.
- API key `coupe-website` with Full access, used only on the server. If it leaks: delete it in Resend, create a
  new one, update `.env`, restart.

### Where the emails are written

- **Confirmation email:** in code, `confirmationHtml()` in `src/app/api/waitlist/route.ts` (subject "You're on the
  list"). Edit and redeploy.
- **Launch announcement:** not in code. Written in the Resend dashboard under **Broadcasts**.

## Operating the list

In the Resend dashboard under **Audience**:

- **See signups:** Contacts, filtered by the Loyalty waitlist segment.
- **Export:** download the contacts as CSV.
- **Remove someone** (they ask, or privacy request): delete the contact.
- **Unsubscribes:** handled by Resend. Every broadcast carries an unsubscribe link; unsubscribed contacts are
  skipped automatically.
- **Delivery problems:** Resend → **Logs**; on the server `docker compose logs web`.

Plan limits (free tier, third-party sources, verify on Resend's pricing page): about 1,000 contacts, 3,000
emails a month, 100 emails a day. The daily cap applies to confirmation emails, so on a very busy day the signup
is still saved but its confirmation may fail.

## Launch day: when the CRM goes live

Do these in order.

1. **Check the CRM signup works** and note its public URL (the link the email will point to).
2. **Write the broadcast** in Resend → **Broadcasts → Create**:
   - From: `Coupé <no-reply@coupecoffee.id>`
   - To: segment **Loyalty waitlist**
   - Content: membership is open, and one clear button to the CRM registration URL. Explain that they need to
     create a new account, because the waitlist isn't carried over.
   - Send a test to yourself first. Resend adds the unsubscribe link automatically.
3. **Send it once.** Don't follow up to people who don't register: they only agreed to this one email.
4. **Update the website** so nobody lands on the waitlist after launch:
   - Change the **Become a member** button / card flow to link to the CRM registration instead of opening
     the waitlist form (`MemberButton` and `MembershipProvider` in `src/components/MembershipModal.tsx`, and the
     membership section copy in `src/components/Sections.tsx`).
   - Remove the "coming soon" wording on the card back.
5. **Clean up the waitlist** (after the announcement has gone out and the redeploy is live):
   - Delete `src/app/api/waitlist/route.ts` and the waitlist form code, and remove the `RESEND_*` variables
     from the server `.env`.
   - Delete the **Loyalty waitlist** contacts/segment in Resend (or export a CSV first if the client wants a
     record), and delete the `coupe-website` API key.
   - Keep the verified domain if the CRM will send email through Resend too.

## Privacy

Contacts' names and emails are held by Resend (a US-based provider). Tell the client, and mention it in the
site's privacy notice if one is added, especially if visitors from regions with strict data rules sign up. Only
the data needed for the one announcement is collected.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Form says "Couldn't save your details" | `docker compose logs web`: wrong or missing `RESEND_API_KEY`, or the key isn't Full access. |
| Form says "Signups are unavailable" | `RESEND_API_KEY` is empty in the server `.env`, or the container wasn't restarted. |
| Form says "Too many tries" | Rate limit hit. Wait 10 minutes (or restart the container). |
| Contact saved but no confirmation email | `RESEND_FROM` empty or on an unverified domain; see Resend → Logs. |
| Same email entered twice shows an error | Resend's duplicate handling differs from what the route assumes (it treats HTTP 409/422 as success). Check the log line and adjust `route.ts`. |
| Emails land in spam | Confirm SPF, DKIM and DMARC are all verified in Resend → Domains; mark the first test as "not spam". |
