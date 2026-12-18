# AI Merge Guide — SkiD hardening + Phase 1 UI/UX

> Audience: an AI assistant (or human) asked to merge this work into `main`.
> Read this whole file before merging. Do not skip the env-var step.

## Branch / PR map

| PR | Branch | Base | What |
|----|--------|------|------|
| [#1](https://github.com/rezmi-20/SkiD/pull/1) | `fix/code-review-hardening` | `main` | Security/correctness hardening + CI |
| [#2](https://github.com/rezmi-20/SkiD/pull/2) | `feat/uiux-discovery` | `fix/code-review-hardening` (stacked) | Phase 1 UI/UX: client discovery |

Combined diff vs `main` at time of writing: **23 files, +626 / −158**.
Both PRs were green (CI `verify` + Vercel) on 2026-12-18. Re-check before merging.

## ⚠️ Step 0 — production env vars BEFORE merging PR #1

Merging PR #1 deploys code whose startup validation **refuses to boot** in
production unless these are set in Vercel **Production** scope:

- `OWNER_SUPER_ADMIN_EMAIL` — owner super-admin address (was hardcoded in `lib/config.ts`)
- `ADMIN_SESSION_SECRET` — ≥32 chars, **different** from `NEON_AUTH_COOKIE_SECRET`
- `CHAPA_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

(Existing required vars still apply: `DATABASE_URL`, `NEON_AUTH_BASE_URL`,
`NEON_AUTH_COOKIE_SECRET`, `NEXT_PUBLIC_APP_URL`, `CORS_ALLOWED_ORIGINS`,
`CHAPA_SECRET_KEY`, `FIN_HMAC_KEY`, `FIN_ENCRYPTION_KEYS`.)
Placeholder-looking values (`example.`, `placeholder`, `changeme`, …) are rejected.
Never ask the user to paste secret values into chat; they set them in Vercel.

Note: strict validation is **production-only** (`VERCEL_ENV=production` or
self-hosted `NODE_ENV=production`). Vercel Preview boots without these vars;
features needing a missing secret fail closed individually.

## Merge procedure

1. Confirm Step 0 is done. If unsure, ask the user — do not merge on assumption.
2. Merge **PR #1** into `main`. Wait for the production deployment; verify
   homepage and login load (not 500). If production 500s, check Vercel runtime
   logs for `Production environment is incomplete…` — it names the missing vars.
3. PR #2 is stacked: after #1 merges, GitHub should retarget #2's base to
   `main`. **Verify the base says `main`** before merging; retarget manually if not.
   `lib/env.ts` was changed identically on both branches, so no conflict expected.
4. Merge **PR #2**. Verify production deploy + CI green on `main`.
5. Smoke-test production: search page trade chips, a worker card (real rating
   or "New", real rate or "Ask for rate", jobs-done), mobile filter bottom sheet,
   login, admin login.
6. Delete both branches after merge (optional).

## What changed vs `main`

### PR #1 — hardening (`fix/code-review-hardening`)
- `proxy.ts` — protected API prefixes (disputes, messages, support,
  private-upload, appeals, worker, list-banks, …) now require a signed-in,
  non-suspended user at the proxy. Public allow-list only: community feed GET,
  worker search/profile GET. Handlers must still enforce role/ownership.
- `lib/env.ts` — production validation in any production runtime (not only
  Vercel); requires the Step-0 vars; admin secret must differ from auth secret;
  preview exempt (see above).
- `lib/admin-session.ts` — dedicated `ADMIN_SESSION_SECRET`, no fallback.
- `lib/config.ts` — owner email from `OWNER_SUPER_ADMIN_EMAIL`.
- `lib/payment-processing.ts` — dispute hold rechecked atomically in the
  release transaction; held release no longer reported as idempotent success.
- `lib/chapa.ts` — webhook verifier no longer accepts a static hash of the secret.
- `lib/strip-image-metadata.ts` (new) + `app/api/upload/route.ts` — EXIF/GPS
  stripping on public uploads; per-user upload rate limit (30/hr/instance).
- `lib/security.ts` — rejects traversal/backslash upload paths; localhost
  upload URLs untrusted in production.
- `package.json` — declares `jose` (was imported undeclared); `typecheck` script.
- `lib/db.ts` — removed unused `undici` import.
- `next.config.js` — dev origins from `ALLOWED_DEV_ORIGINS` (hardcoded IP/tunnel removed).
- `playwright.config.ts` — cross-platform; `README.md` added;
  `.github/workflows/ci.yml` — CI: install, typecheck, `check:auth`,
  `check:workflow`, `check:payment`, build (placeholder env, build-time only).
- `scripts/check-payment-safety.mjs` — stale evidence patterns fixed
  (`check:payment` was failing on `main` before this work).

### PR #2 — Phase 1 UI/UX (`feat/uiux-discovery`)
- `app/api/workers/route.ts` — **honest ratings**: `avg_rating` is `NULL` until
  a client rates the worker (previously fabricated 3.5★, or 5.0★ for
  certificate holders; the min-rating filter matched invented scores — now
  real ratings only). Adds real `completed_jobs` count.
- `components/search/WorkerCard.tsx` — no invented ETB 450/hr ("Ask for rate"),
  "New" instead of fake rating, jobs-done, text "Verified" badge, 44px
  actions, focus rings, reduced-motion.
- `app/(client)/client/search/page.tsx` — "What do you need done?" heading,
  one-tap trade chips + Available-now/Verified toggles, removable applied-filter
  chips, zero-result recovery (Clear search / Show all trades / Widen distance),
  mobile filters as a **bottom sheet**, aria-live result count, honest preview stats.
- `components/search/SearchFilters.tsx` — 44px targets, `aria-pressed`.
- `lib/i18n/user-flows.ts` — new strings in English, Amharic, Afaan Oromoo.
- `components/search/types.ts` — `completedJobs` on `Worker`.

## Known limitations / gotchas

- **Auth "invalid origin" on Vercel Preview** is expected: Neon Auth trusted
  origins only include the production domain. To test login on a preview, add
  that preview origin in Neon Auth settings; otherwise test auth on production.
- DB-backed flows were not tested against the real Neon database during
  development (no credentials); verify worker cards with real data post-merge.
- Upload rate limit is in-memory per instance (best-effort, not distributed).
- The GitHub app used for pushing has **no workflows permission** — it cannot
  push `.github/workflows/*` changes. A human must commit workflow files.
- Intermediate commit `7c7ad70` failed Vercel build (i18n keys landed a commit
  before their translations). Superseded; ignore that deployment.

## Verification commands

```bash
npm run typecheck
npm run check:auth
npm run check:workflow
npm run check:payment
npm run build   # needs env vars; CI workflow shows placeholder set
```

## If something breaks after merge

- Production 500 with `Production environment is incomplete…` → missing/invalid
  env var named in the message; set it in Vercel Production and redeploy.
- Rollback: revert the merge commit on `main` (PR #2 first, then PR #1) or
  redeploy the previous production deployment in Vercel.
