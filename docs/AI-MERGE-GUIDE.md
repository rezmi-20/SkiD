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

---

# Full repo analysis (2026-12-18)

## Already strong on `main` (keep, don't regress)
- Nonce CSP, HSTS and security headers; versioned admin sessions rechecked in DB.
- Chapa amount/currency/tx_ref re-verification server-side; idempotent payment release.
- Fayda FIN encryption with key ring; placeholder-secret rejection.
- Worker location privacy: coordinates rounded unless an active job relationship exists.
- Trilingual contract documents (English, Afaan Oromoo, Amharic).

## Security findings — FIXED in PR #1 / #2
| # | Finding on `main` | Fix |
|---|-------------------|-----|
| S1 | Proxy listed protected APIs but didn't enforce sessions for non-admin routes; missed disputes/messages/support/private-upload/appeals/worker/list-banks | Auth backstop in `proxy.ts`; only public worker/community GETs allow-listed |
| S2 | Admin session secret fell back to Neon auth cookie secret | Dedicated `ADMIN_SESSION_SECRET` required, must differ |
| S3 | Owner super-admin email hardcoded in source | `OWNER_SUPER_ADMIN_EMAIL` env var |
| S4 | Env validation only ran on Vercel; missing secrets booted silently | Strict production validation (preview exempt, fail-closed per feature) |
| S5 | Payment dispute hold checked before verification, not atomically at release (race) | Hold rechecked inside release transaction |
| S6 | Chapa webhook accepted a static hash of the secret itself | Only body-bound signatures accepted |
| S7 | Public uploads kept EXIF/GPS metadata; no rate limit | Metadata stripping + 30/hr/user limit |
| S8 | Upload URL validation trusted localhost in production and `/uploads/../` paths | Traversal rejected; localhost untrusted in production |
| S9 | Fabricated trust data: 3.5★/5.0★ defaults, invented ETB 450/hr, rating filter matched invented scores | Real ratings or "New"; "Ask for rate"; real completed-jobs count |

## Coding-standard findings — FIXED
- `jose` imported but undeclared in `package.json` (works only via transitive dep) → declared.
- Unused `undici` import in `lib/db.ts` → removed.
- No CI, no `typecheck` script → GitHub Actions CI + typecheck; `check:payment` was failing on `main` (stale patterns) → fixed.
- Playwright config hardcoded a Windows `chrome.exe` path → cross-platform.
- Hardcoded dev IP/tunnel origins in `next.config.js` → `ALLOWED_DEV_ORIGINS` env.
- No root README → added. This merge guide added in `docs/`.

## Still open — recommended next (NOT in these PRs)
Priority order for whoever continues:
1. **Tests — started**: `npm run test:unit` (Node built-in runner, no new
   deps) has 21 tests: Chapa webhook signatures (incl. static-hash forgery
   rejection), production env validation, EXIF/GPS upload stripping,
   money-state mapping. Add `- run: npm run test:unit` to
   `.github/workflows/ci.yml` (human commit — app lacks workflow permission).
   Still open: payment-release DB rules + Playwright coverage.
2. **`any` types**: ~475 occurrences. Type API responses (start with
   `/api/workers`, payments, contracts) — several bugs above hid behind `any`.
3. **Dead code in repo**: `*.backup.jsx` components (LandingPage, Hero,
   Categories, Testimonials) and `lib/mock-*.ts` / `mockData.ts` committed.
   Delete or move to a fixtures folder excluded from build; git history keeps them.
4. **Giant files**: `lib/translations.ts` ~5,900 lines, `ContractDetails.tsx`
   ~2,700, `UnifiedChatWorkspace.tsx` ~2,000, search page ~1,100. Split by
   feature; extract hooks (data fetching) from page components.
5. **Design tokens**: BoardUI rules say semantic tokens only, but search UI has
   100+ raw `#45BA50` hex values. Introduce brand tokens and migrate.
6. **Rate limiting** is in-memory per instance; move to a shared store
   (e.g. Upstash/DB) before scaling, and add limits to auth/message endpoints.
7. **Preview auth**: add Vercel preview origins to Neon Auth trusted origins
   (or a stable preview domain) so previews are testable end-to-end.
8. **Observability**: structured logging + error tracking; only 2 `console.log`
   (good) but no central error reporting found.
9. **Accessibility/perf budget** (UI/UX Phase 0): LCP ≤2.5s, CLS ≤0.1 on
   throttled low-end Android; audit image sizes (worker photos) and bundle.
10. **Dependency hygiene**: run `npm audit`, pin/upgrade NextAuth beta, remove
    unused packages; enable Dependabot (human must add workflow/config files —
    the GitHub app here has no workflows permission).

## UI/UX roadmap status
All phases implemented on `feat/uiux-discovery` (PR #2), 2026-12-18:
Phase 0 foundations (a11y targets/focus/reduced-motion) ·
Phase 1 discovery (trade chips, honest trust, bottom-sheet filters) ·
Phase 2 onboarding/Fayda (resumable draft excluding password/FIN, "have these
ready" checklist, clickable step chips, verification status timeline) ·
Phase 3 money-state timeline on payment page + contract detail
(Agreed → Paid & held → In progress → Confirm → Released; disputed = frozen) ·
Phase 4 chat safety strip + dispute progress timeline on dispute cards ·
Phase 5 admin "Needs attention" action queues (verification/disputes/contracts) ·
Phase 6 recent-searches personalisation (device-local, max 5, clearable).
Shared component: `components/uiux/ProgressTimeline.tsx`; strings en/am/om
under `uiux.*` in `lib/i18n/user-flows.ts`.
