# Coupé Coffee website and The Regulars

Next.js 16 (App Router) + Tailwind CSS v4, PostgreSQL, and a background worker. Two things live here:

- **The website:** a single page (`/`). Content is in `src/lib/menu.ts` (menu) and `src/lib/site.ts` (nav, hours,
  address, links). Several values are placeholders (`TODO(client)`).
- **The Regulars**, the loyalty program: members at `/member`, the owner and staff at `/admin`, working with the
  cafe's Runchise POS.

This is Next.js 16: read `node_modules/next/dist/docs/` before using framework APIs (see `AGENTS.md`).

## Where it stands (23 December 2026)

**Not live yet.** Task by task: [`docs/plan/STATUS.md`](docs/plan/STATUS.md).

| Area | State |
|---|---|
| Sign-up, sign-in, phone number confirmation | Built. Real email delivery not yet tested |
| Member pages: card, rewards, levels, history, profile, account deletion | Built |
| Admin: counter, members, levels, rewards, problems, reports, settings, users, audit | Built |
| Levels, benefits and rewards | Built. All numbers and texts are placeholders |
| Email notices | Built. Not yet sent through Resend |
| Runchise: linking, sales, voids, promo codes, webhooks | Built, **never run against the live account**, off by default |
| Health check, alerts, encrypted backups | Built. No off-server copy or uptime monitor set up yet |
| Terms and privacy notice | Drafts, not reviewed |
| QR code, WhatsApp messages, campaigns | Not built |

**Before updating a server that still shows the waitlist:** this code has no waitlist form. Send the waitlist
announcement first ([`docs/waitlist-resend.md`](docs/waitlist-resend.md)) and add the new `.env` values
(see Deploy).

**Still needed from the owner:** the stamp rule, the rewards, the level amounts and benefits, approval of
the terms and privacy texts, and a Runchise API key.

## Run it locally

Needs Node 22 or newer and Docker.

### Every day

```bash
docker start coupe-demo-db
npm run dev
```

Open the address it prints (usually http://localhost:3000). To stop: `Ctrl+C`, then `docker stop coupe-demo-db`.

| Sign in at | Email | Shows |
|---|---|---|
| `/admin/login` | `owner@example.test` | Admin panel |
| `/member/login` | `member3@example.test` | Bronze, close to Silver |
| `/member/login` | `member5@example.test` | Silver, close to Gold |
| `/member/login` | `member6@example.test` | Gold |
| `/member/login` | `member7@example.test` | Platinum |

The code is always `123456` (development only; production ignores it).

To try a reward: sign in as `member7`, open **Rewards**, get a code, then enter it at `/admin/counter`.

### First time on a new machine

1. Create `.env.development.local` (git ignores it). It wins over `.env`, and the empty Resend values mean
   nothing is emailed:

   ```bash
   DATABASE_URL=postgres://crm_app:demo_app@127.0.0.1:55433/crm
   MIGRATE_DATABASE_URL=postgres://crm_owner:demo@127.0.0.1:55433/crm
   APP_DB_PASSWORD=demo_app
   SESSION_SECRET=local-demo-secret-not-for-production-0123456789
   AUTH_DEV_CODE=123456
   RESEND_API_KEY=
   RESEND_FROM=
   ```

2. Create the database and fill it with made-up members:

   ```bash
   npm install
   docker run -d --name coupe-demo-db -e POSTGRES_USER=crm_owner -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=crm -p 127.0.0.1:55433:5432 postgres:18
   npm run db:migrate
   npm run db:seed
   npm run admin:create-owner -- owner@example.test "Demo Owner"
   ```

After pulling new code, run `npm run db:migrate` again. The scheduled jobs (sales sync, code expiry, emails,
alerts) run only with `npm run worker`; the pages work without it.

## Checks

```bash
npm test          # starts a throwaway database in Docker
npm run lint
npm run build
```

## Deploy (own server + Cloudflare Tunnel)

On the server (Ubuntu with Docker), in the project folder:

```bash
cp .env.example .env    # POSTGRES_PASSWORD, APP_DB_PASSWORD, SESSION_SECRET, RESEND_API_KEY, RESEND_FROM,
                        # BACKUP_PASSPHRASE, ALERT_EMAIL
echo 'TUNNEL_TOKEN=<token from Cloudflare>' > .env.tunnel
docker compose --profile tunnel up -d --build

# Once: the first owner and the organisation
docker compose run --rm worker node dist/cli/create-owner.js you@example.com "Your Name" \
  --org-slug coupe --org-name "Coupé Coffee"
```

This starts the database, applies migrations, then starts the site, the worker and the tunnel. The site listens on
`127.0.0.1:3100`; the tunnel publishes it (public hostname → `http://web:3000`), so no port is opened. Update with
`git pull && docker compose --profile tunnel up -d --build`.

The database lives in the `dbdata` volume, and `docker compose down -v` deletes it. A daily encrypted backup is
written to `./backups`; copying it off the server, restoring and monitoring are in
[`docs/runbook.md`](docs/runbook.md).

**Runchise:** follow [`docs/runchise-handover.md`](docs/runchise-handover.md). It needs the owner's API key and a
test sale at the counter.

## Documentation

| Where | What |
|---|---|
| [`docs/crm/`](docs/crm/00-overview.md) | Design: overview, data, Runchise, screens, messaging, privacy, counter steps |
| [`docs/plan/`](docs/plan/ROADMAP.md) | Roadmap, task status, the Runchise tests still to run, owner decisions |
| [`docs/adr/`](docs/adr) | Technical decisions; `proposals/` holds questions raised |
| [`docs/runbook.md`](docs/runbook.md) | Health, alerts, backups and restore |
| [`CLAUDE.md`](CLAUDE.md) | Rules for coding agents |
