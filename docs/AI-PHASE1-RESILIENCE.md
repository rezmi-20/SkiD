# AI Phase 1 + provider-failure resilience

Branch: `feat/ai-phase1-resilience` (stacked on `feat/uiux-discovery` / PR #2,
which is stacked on `fix/code-review-hardening` / PR #1). Nothing here is
merged; this document is the review guide.

## What was added

| Piece | File |
|---|---|
| Resilience primitives: timeout, circuit breaker, sensitive-text redaction | `lib/provider-resilience.ts` |
| AI assistant logic: provider client + deterministic local fallback | `lib/ai-assist.ts` |
| Authenticated, rate-limited assistant API | `app/api/ai/assist/route.ts` |
| Provider status endpoint (configured/degraded, no secret values) | `app/api/health/route.ts` |
| Assistant UI panel (job drafting + support answers, en/am/om) | `components/ai/AiAssistPanel.tsx` |
| Wired into client job-request page and client/worker support pages | `app/(client)/client/jobs/new/page.tsx`, `app/(client)/client/support/new/page.tsx`, `app/(worker)/worker/support/new/page.tsx` |
| `/api/ai` added to protected API prefixes | `proxy.ts` |
| Unit tests (fallback, trade detection, redaction, circuit breaker) | `tests/unit/ai-assist.test.mjs` |

## How the AI works — and how it fails

AI Phase 1 is **assistive only**: drafting job requests and answering common
support questions. It never approves verification, releases payment, or
decides disputes; those stay with administrators.

The provider is optional and provider-agnostic (any OpenAI-compatible chat
API). Behaviour by situation:

| Situation | Behaviour |
|---|---|
| No API key / model configured | Local fallback answers; UI labels it "Basic draft (AI unavailable)" |
| `AI_ASSIST_ENABLED=false` | Assistant API returns 503; forms work exactly as before |
| Provider times out (12s), errors, or returns junk | Local fallback answers; result marked `degraded: true` |
| Provider fails 3 times in a row | Circuit breaker opens for 60s; requests fail fast to fallback instead of waiting |
| Provider recovers | Trial call after cooldown closes the circuit automatically |
| User writes FIN/phone/email in the text | Redacted before anything is sent to the provider |
| User spams the assistant | 20 requests/hour/user, then 429 |

The fallback is deterministic (keyword trade detection in English, Amharic
and Afaan Oromoo + prepared support answers). It never invents prices,
ratings or availability. No training data is needed for this phase, and no
user data is used to train anything.

## Provider-failure matrix (existing providers)

| Provider | If it fails today | Longer-term fallback |
|---|---|---|
| AI (new) | Local fallback answers; feature can be killed with `AI_ASSIST_ENABLED=false` | Switch provider by env vars only |
| Cloudinary (uploads) | 3.5s timeout, then "Photo storage is temporarily unavailable" (503); rest of app continues | S3-compatible storage behind the same upload module |
| Chapa (payments) | New payments pause; contracts/messaging continue; payments stay pending and reconcile on recovery; release is idempotent so retries cannot double-pay | Second provider (e.g. Telebirr) behind `lib/chapa.ts`-style wrapper |
| Maps (Leaflet/OSM) | Map view degrades; list search still works | Alternative tile provider |
| Neon Auth | New logins fail; existing sessions/admin session are separate | Trusted-origin config; auth migration is a project, not a toggle |
| Neon Postgres | Most of the app is unavailable — the true single point of failure | Backups/export, paid tier guarantees; standard Postgres keeps migration feasible |

Provider code stays isolated in wrapper modules (`lib/chapa.ts`, `lib/db.ts`,
`lib/cloudinary-private.ts`, `lib/ai-assist.ts`) so replacing a provider is a
module rewrite, not a system rebuild.

## Enabling a real AI provider

Set in the deployment environment (never commit real values):

```text
AI_ASSIST_ENABLED=true
AI_PROVIDER_API_KEY=<server-side key>
AI_PROVIDER_BASE_URL=https://api.openai.com/v1   # or another compatible API
AI_MODEL=<model name>
```

Before enabling in production: confirm the provider's data-retention terms,
set a spending cap with the provider, and have Amharic/Afaan Oromoo output
checked by a native speaker. The panel strings in `AiAssistPanel.tsx` also
need that proofread.

## Review checklist

- [ ] Fallback quality: try job drafts with no key configured (plumbing,
      electrical, painting, vague text) in en/am/om.
- [ ] Source labelling: fallback answers are never presented as AI output.
- [ ] Privacy: FIN/phone/email in assistant text is redacted (unit-tested).
- [ ] Kill switch: `AI_ASSIST_ENABLED=false` disables the API, forms unaffected.
- [ ] `/api/health` shows provider configuration without secret values.
- [ ] Rate limit: 21st assistant request within an hour returns 429.
- [ ] Decide provider + model + budget cap before setting any key.

## Phase 2 modes (same branch)

Added one by one after Phase 1, same fallback/kill-switch/redaction rules:

| Mode | Where | Fallback without provider |
|---|---|---|
| Worker profile assistant | Worker settings → Professional | Bio scaffold + keyword skill extraction, never invents years/certificates |
| Contract summariser | Contract detail page | Extractive summary + risk rules (missing price/date/materials, advance/off-platform payment) |
| Chat safety + translation | Chat workspace (sparkle toggle + pre-send warning) | Safety rules run locally and warn before sending; translation honestly reports it needs the provider |
| Admin copilot | Admin dispute case page | Extractive case summary + human-decision checklist; API requires an admin session (403 otherwise), never recommends who should win |

Semantic search, photo-to-job, voice input and price/ranking/fraud models remain future work: they need embeddings/vision/speech providers or production data first.
