# Coupé Coffee website

Next.js (App Router) + Tailwind CSS v4. Single-page marketing site, responsive.

- Content: `src/lib/menu.ts` (menu), `src/lib/site.ts` (nav, hours, address, links). Several values are placeholders (`TODO(client)`).
- Membership: "The Regulars" CRM. The membership section links to `/member/join` and `/member/login`; the nav has a "Member sign in" link. The waitlist form and `/api/waitlist` are gone on this branch. Design: [`docs/crm`](docs/crm). History of the waitlist and the launch-day checklist: [`docs/waitlist-resend.md`](docs/waitlist-resend.md).
- Runchise (POS): built, not yet run against the live account, and off by default. See [`docs/runchise-handover.md`](docs/runchise-handover.md).

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run lint
```

## Deploy (own server + Cloudflare Tunnel)

On the server (Ubuntu with Docker), in the project folder:

```bash
cp .env.example .env          # fill in the Resend values
echo 'TUNNEL_TOKEN=<token from Cloudflare>' > .env.tunnel
docker compose --profile tunnel up -d --build
```

The site listens on `127.0.0.1:3000` only; the `cloudflared` container publishes it through the tunnel
(public hostname → `http://web:3000`), so no port is opened on the server. Update with
`git pull && docker compose --profile tunnel up -d --build`. Without `--profile tunnel` only the site starts.

Note: this is Next.js 16 — read `node_modules/next/dist/docs/` before using framework APIs (see `AGENTS.md`).

## CRM (The Regulars) — in planning

The loyalty program is being built in this repository, working with the cafe's Runchise POS. No CRM code exists yet.

- Design: [`docs/crm/00-overview.md`](docs/crm/00-overview.md) and the files after it.
- Plan and progress: [`docs/plan/ROADMAP.md`](docs/plan/ROADMAP.md), [`docs/plan/STATUS.md`](docs/plan/STATUS.md).
- Start with Phase 0 (spike against the live Runchise account): [`docs/plan/phase-0-spike.md`](docs/plan/phase-0-spike.md).
- Rules for coding agents: [`CLAUDE.md`](CLAUDE.md).
