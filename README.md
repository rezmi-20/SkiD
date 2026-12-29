# SkiD (DireSkill)

A skills and services marketplace with client, worker, community and admin
areas: jobs, contracts, messaging, Chapa payments, disputes/appeals, and
Fayda identity verification.

## Stack

- Next.js (App Router), React, TypeScript, Tailwind CSS, BoardUI components
- Drizzle ORM + Neon Postgres, Neon Auth
- Chapa payments, Cloudinary uploads, Leaflet maps

## Getting started

See [SETUP.md](./SETUP.md) for the full setup guide.

```bash
npm install
cp .env.example .env.local   # fill in real development values
npm run dev
```

Production requires every variable in `.env.example` to be set to a real
value; the app validates this at startup and refuses placeholder secrets,
missing payment/admin secrets, or an admin session secret that reuses the
auth cookie secret.

## Useful commands

```bash
npm run typecheck        # tsc --noEmit
npm run build            # production build (runs check:auth first)
npm run check:auth       # auth consistency checks
npm run check:workflow   # core workflow rules
npm run check:payment    # payment safety checks
npm run test:browser     # Playwright smoke test
```

There are many more `check:*`, `db:migrate:*` and seed scripts in
`package.json`. Seed/reset scripts are for development only and are blocked
in production by environment validation.

## Notes for contributors

- API routes under protected prefixes require a signed-in session at the
  proxy layer (`proxy.ts`); handlers must still enforce role and ownership.
  Public reads (worker search/profile, community feed) are
  explicitly allow-listed there.
- UI code follows the BoardUI rules in [AGENTS.md](./AGENTS.md).
- Never commit real secrets, personal IPs, or tunnel hostnames. For LAN or
  tunnel development set `ALLOWED_DEV_ORIGINS` in your local environment.
