# 0010 — Account notices by email

Date: 2026-12-23. Status: accepted.

## Decision

- The worker **derives** notices from the data every 10 minutes (new members, stamps, codes, levels)
  and queues them in `messages`; the unique key makes each cause send once. No write path had to change.
- `member_levels` remembers the level last seen, so a change is announced once.
- Sent between 08:00 and 21:00 outlet time, retried up to five times, dropped after 48 hours.
- At most 60 a day by default (`NOTICE_EMAILS_PER_DAY`), so notices cannot use up the Resend allowance
  that sign-in codes need. Sign-in codes are sent directly and do not queue.
- "Level about to drop" counts as marketing: consent needed, with a signed unsubscribe link.
- "Reward ready" is part of the "stamps added" email.

## Consequences

A notice can arrive up to about 40 minutes after its cause. A crash between sending and marking can
send one notice twice.
