# 01 — Architecture

## Components

```mermaid
flowchart LR
  M[Member's phone<br/>/member] -- HTTPS --> W
  O[Owner's browser<br/>/admin] -- HTTPS --> W
  subgraph Server [Coupé server, docker compose]
    W[web: Next.js<br/>site, member, admin, API] --> D[(PostgreSQL)]
    K[worker: Node process<br/>sync, expiry, messages] --> D
  end
  K -- poll sales, create codes --> R[Runchise public API]
  W -- find/create customer, create codes --> R
  K -- email --> E[Resend]
  K -- WhatsApp, later --> A[Meta WhatsApp Cloud API]
  W -- login codes --> E
  C[Cashier] -- attach member, enter code --> P[Runchise POS]
  P --> R
```

- **web** is the existing Next.js app. It keeps serving the marketing site and gains `/member`,
  `/admin` and `/api/*` routes. It answers requests and never runs long jobs.
- **worker** is a second process started from the same image with a different command. It runs
  scheduled jobs: Runchise sync, reward-code expiry, nightly reconciliation, and message sending.
- **PostgreSQL** is the system of record for members, the stamp ledger, rewards, codes and messages.
- **Runchise** is the system of record for sales. The CRM never writes sales.

Why a separate worker: the sync must run every 30 to 60 seconds whether anyone visits the site or
not, and a Next.js request handler is the wrong place for a loop. Same codebase, same image, two
containers.

## Repository layout (target)

Only the folders that will be added are listed; existing site files stay where they are.

```
src/
├── app/
│   ├── (site)/            existing marketing page (may stay at app/page.tsx)
│   ├── member/            member area (see 04-member-app.md)
│   ├── admin/             admin area (see 05-admin.md)
│   └── api/
│       ├── auth/          email code request/verify, logout
│       ├── member/        profile, card, history, rewards, redeem
│       └── admin/         members, adjustments, rewards, reports
├── crm/                   engine: no React, no Next imports, no client name
│   ├── ledger/            stamp ledger: post, reverse, hold, release, balance
│   ├── rules/             earn rule: which lines earn, caps
│   ├── tiers/             levels by spend (ADR 0007)
│   ├── sync/              Runchise sales into stamps and spend
│   ├── rewards/           catalog, code issue, redeem, expire
│   ├── members/           registration, phone normalisation, linking
│   ├── runchise/          typed API client, rate limiter, mapping to our types
│   ├── messaging/         email and WhatsApp senders, templates, consent checks
│   └── jobs/              job definitions run by the worker
├── worker/                worker entry point (starts the scheduler)
└── db/                    schema, migrations, seed for development
```

Rules:

- `src/crm` does not import from `src/app` or React. Route handlers and server actions call into
  `src/crm`; they hold no business logic.
- Only `src/crm/runchise` talks to Runchise. Only `src/crm/ledger` writes ledger rows.
- Library choices (database toolkit, job scheduler, QR generator, validation) are recorded as ADRs in
  `docs/adr/` when task F-01 makes them. Read current documentation before choosing; this is
  Next.js 16 (see `AGENTS.md`).

## Identity

| Who | How they sign in | Notes |
|---|---|---|
| Member | Email + 6-digit code sent by Resend, valid 10 minutes, 5 attempts | Session cookie, HTTP-only, 90 days, renewed on use |
| Member's phone | WhatsApp code to the phone number (D6) | Required once, before first redemption |
| Owner, staff | Email + 6-digit code, like members, but only for addresses in `admin_users` | Session cookie, 12 hours |
| Worker, web → Runchise | Runchise API key in server `.env` | One key for the CRM only, so its 60 requests/minute budget is not shared |

No passwords anywhere. Codes are stored hashed and are single use. Every sign-in endpoint is rate
limited per IP and per email.

## How the main flows run

**Register.** Member enters name, email, phone, birthday month, consents → email code → on verify the
web asks Runchise for a customer with that phone; links it if found, creates it if not → member is
created with `runchise_customer_id`.

**Earn.** Cashier attaches the member to the bill in Runchise → bill is paid → worker reads the sale →
finds the member by Runchise customer id → applies the earn rule → writes ledger rows → queues a
message. Details in `03-runchise-integration.md`.

**Redeem.** Member taps a reward → web places a hold in the ledger and asks Runchise to create a
single-use code for that reward's promo → member shows the code → cashier enters it in Runchise →
worker sees the code on a paid sale and turns the hold into a redemption. If 15 minutes pass first,
the worker deactivates the code in Runchise, then releases the hold.

## Deployment

Same server and Cloudflare Tunnel as the site today. `docker-compose.yml` gains:

- `db`: PostgreSQL, data on a named volume, not published on any port.
- `worker`: same image as `web`, different command.
- a nightly backup job (dump, encrypt, copy off the server). The restore procedure is written and
  rehearsed in task L-02 before launch.

Secrets stay in the server `.env` (never committed): database URL, Runchise API key and location id,
Resend key, session secret, later WhatsApp tokens.

## Decision notes

**Why our own ledger and not Runchise points (D2).** Runchise exposes points (`available_point`,
`adjust_point`) but earning rules are set only in its dashboard, and there is no way to hold points
or attach a reason we control. Owning the ledger gives exact history, holds for open codes, and a
path to reuse. Cost: Runchise's own earning must be switched off so stamps are not doubled (O2).

**Why stamps (D4).** The site already promises a 10-stamp card. "1 stamp per drink" is easy for a
cashier to explain and easy for the member to check against their receipt.

**Why promo codes (D5).** Runchise's own point redemption at the counter would let anyone holding a
screenshot of a member's QR spend that member's points. A code exists only after the member signs
in, works once and expires.
