# Instructions for coding agents

This repository is the Coupé Coffee website and, from Phase 1, The Regulars CRM. You implement the
CRM design task by task. You do not redesign it.

Read `AGENTS.md` first: this is Next.js 16, and its APIs differ from older versions.

## Before you write code

1. Read `docs/crm/00-overview.md` and `docs/crm/01-architecture.md` once per session.
2. Open `docs/plan/STATUS.md`; take the first `todo` task whose phase can start
   (`docs/plan/ROADMAP.md`). Read its task in the phase file and the design docs it names.
3. Read `docs/plan/spike-results.md`. Where it contradicts a design doc, the spike result wins;
   fix the design doc in the same commit.
4. Read the existing code you will touch.

## Rules

- **One task per session.** Tests are part of the task. Update `STATUS.md`. Commit as
  `<task id>: <what changed>`.
- **The ledger is append-only.** Never update or delete a `stamp_ledger` row. A correction is a new row.
- **Idempotency lives in the database** (unique keys), not only in code.
- **Integers only** for rupiah and stamps. Runchise sends money as decimal strings; convert in
  `src/crm/runchise` and nowhere else.
- **Only `src/crm/runchise` calls Runchise.** Respect the 60 requests/minute limit through its limiter.
- **`src/crm` has no React or Next imports and no client name.** Brand text lives in UI and templates.
- **No personal data in logs.** Log member ids, never phone numbers, emails or names. Never log API keys
  or codes.
- **Do not invent business rules** (earn rule, caps, rewards, expiry, prices). They are settings decided
  by the owner (`ROADMAP.md`, O1–O9).
- **Check current documentation** before using any library, and record choices between libraries as an
  ADR in `docs/adr/`.
- **Counter claims need the counter.** Anything about the Runchise cashier screen, scanners or phones is
  done only after a run on the real device, recorded with model names in `STATUS.md`.
- **Don't break the marketing site.** It must build and behave the same after every task.

## When the design does not fit

Stop. Write the problem and options in `docs/adr/proposals/NNN-title.md`, mark the task `blocked` in
`STATUS.md`, and report. Small gaps you fill with the simplest choice consistent with the docs,
updating the doc in the same commit.

## Definition of done

Every **Accept** line holds, shown by a test where possible; lint and build pass; docs updated; no TODO
without a task id.
