# Coupé Coffee website

Next.js (App Router) + Tailwind CSS v4. Single-page marketing site, responsive.

- Design source of truth: `design/Coupe Website Final.dc.html` (reference only — not built or linted).
- Content: `src/lib/menu.ts` (menu), `src/lib/site.ts` (nav, hours, address, links). Several values are placeholders (`TODO(client)`).
- Membership waitlist modal is a UI stub — see `src/components/MembershipModal.tsx`.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run lint
```

## Deploy (own server)

```bash
docker compose up -d --build   # serves on 127.0.0.1:3000; proxy it with Caddy/nginx
```

Note: this is Next.js 16 — read `node_modules/next/dist/docs/` before using framework APIs (see `AGENTS.md`).
