# Coupé Coffee website and The Regulars

Next.js 16 (App Router) + Tailwind CSS v4, PostgreSQL, and a background worker. Two things live here:

- **The website:** a single page (`/`). Content is in `src/lib/menu.ts` (menu) and `src/lib/site.ts` (nav, hours,
  address, links). Several values are placeholders (`TODO(client)`).
- **The Regulars**, the loyalty program: members at `/member`, the owner and staff at `/admin`, working with the
  cafe's Runchise POS.

This is Next.js 16: read `node_modules/next/dist/docs/` before using framework APIs (see `AGENTS.md`).

## Where it stands (22 December 2026)

**Not ready for production.** Task by task: [`docs/plan/STATUS.md`](docs/plan/STATUS.md).

| Area | State |
|---|---|
| Sign-up and sign-in by email code | Built. Real email delivery not yet tested |
| Levels (Bronze to Platinum, by spend) and stamps | Built. Thresholds and benefits are placeholders |
| Member pages: card, levels, history, profile | Built |
| Admin: overview, members, stamp corrections, blocking, levels | Built |
| Runchise: member linking, sales sync, voids | Built, **never run against the live account**, off by default |
| Rewards and redeeming, QR code, welcome email | Not built |
| Privacy notice, data deletion and export | Not built |
| Backups, health check, alerts | Not built |

**Branches.** `main` still has the waitlist. `launch/crm-membership` swaps it for member sign-up.
`feature/runchise-integration` builds on that with Runchise, levels and the member area. Before deploying either
of the last two, send the waitlist announcement ([`docs/waitlist-resend.md`](docs/waitlist-resend.md)).

## Run it locally

Needs Node 22 or newer and Docker.

```bash
npm install
docker run -d --name coupe-demo-db -e POSTGRES_USER=crm_owner -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=crm \
  -p 127.0.0.1:55433:5432 postgres:18
```

Add to `.env` (local values only):

```bash
DATABASE_URL=postgres://crm_app:demo_app@127.0.0.1:55433/crm
MIGRATE_DATABASE_URL=postgres://crm_owner:demo@127.0.0.1:55433/crm
APP_DB_PASSWORD=demo_app
SESSION_SECRET=local-demo-secret-not-for-production-0123456789
AUTH_DEV_CODE=123456
```

So that nothing is emailed, leave `RESEND_API_KEY` and `RESEND_FROM` empty (comment them out if set). Then:

```bash
npm run db:migrate
npm run db:seed                                     # 12 made-up members across the four levels
npm run admin:create-owner -- owner@example.test "Demo Owner"
npm run dev                                         # http://localhost:3000
```

Sign in with any address below and the code `123456` (development only; production ignores it).

| Address | Page | Shows |
|---|---|---|
| `member3@example.test` | `/member/login` | Bronze, close to Silver |
| `member5@example.test` | `/member/login` | Silver, close to Gold |
| `member6@example.test` | `/member/login` | Gold |
| `member7@example.test` | `/member/login` | Platinum |
| `owner@example.test` | `/admin/login` | Admin |

The worker is only needed for scheduled jobs: `npm run worker`.

## Checks

```bash
npm test          # starts a throwaway database in Docker
npm run lint
npm run build
```

## Deploy (own server + Cloudflare Tunnel)

On the server (Ubuntu with Docker), in the project folder:

```bash
cp .env.example .env    # POSTGRES_PASSWORD, APP_DB_PASSWORD, SESSION_SECRET, RESEND_API_KEY, RESEND_FROM
echo 'TUNNEL_TOKEN=<token from Cloudflare>' > .env.tunnel
docker compose --profile tunnel up -d --build

# Once: the first owner and the organisation
docker compose run --rm worker node dist/cli/create-owner.js you@example.com "Your Name" \
  --org-slug coupe --org-name "Coupé Coffee"
```

This starts the database, applies migrations, then starts the site, the worker and the tunnel. The site listens on
`127.0.0.1:3100`; the tunnel publishes it (public hostname → `http://web:3000`), so no port is opened. Update with
`git pull && docker compose --profile tunnel up -d --build`.

The database lives in the `dbdata` volume. **There are no backups yet** (task L-02), and `docker compose down -v`
deletes it.

**Runchise:** follow [`docs/runchise-handover.md`](docs/runchise-handover.md). It needs the owner's API key and a
test sale at the counter.

## Documentation

| Where | What |
|---|---|
| [`docs/crm/`](docs/crm/00-overview.md) | Design: overview, data, Runchise, screens, messaging, privacy, counter steps |
| [`docs/plan/`](docs/plan/ROADMAP.md) | Roadmap, task status, the Runchise tests still to run, owner decisions |
| [`docs/adr/`](docs/adr) | Technical decisions; `proposals/` holds questions raised |
| [`CLAUDE.md`](CLAUDE.md) | Rules for coding agents |
