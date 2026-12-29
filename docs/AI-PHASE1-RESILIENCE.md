# AI Phase 1 & 2 + Provider Resilience + Human Verification

Integrated onto `main` with security, trilingual UI, and schema fixes applied.

## Components Added / Updated

| Piece | File |
|---|---|
| Resilience primitives: timeout, circuit breaker, sensitive-text redaction (preserving ISO dates) | `lib/provider-resilience.ts` |
| AI assistant logic: provider client + deterministic local fallback across 6 modes | `lib/ai-assist.ts` |
| Trilingual chat-safety warnings | `lib/chat-safety.ts` |
| Authenticated, role-authorized, rate-limited assistant API (`20/hr/actor`) | `app/api/ai/assist/route.ts` |
| Shallow public health + admin-gated provider status endpoint | `app/api/health/route.ts` |
| Trilingual assistant panel (`en`/`am`/`om`, `user` + `admin` surface modes) | `components/ai/AiAssistPanel.tsx` |
| Dual-mode CAPTCHA / Human Verification (Turnstile + signed HMAC challenge fallback) | `lib/human-verification.ts`, `app/api/security/challenge/route.ts`, `components/security/HumanVerificationField.tsx` |
| Unit tests (AI fallbacks, ISO date preservation, circuit breaker, human challenge + replay/honeypot/timing guards) | `tests/unit/ai-assist.test.mjs`, `tests/unit/human-verification.test.mjs` |

## Anti-Bot & CAPTCHA Behavior

- **Google reCAPTCHA or Cloudflare Turnstile when configured:** If `RECAPTCHA_SITE_KEY` + `RECAPTCHA_SECRET_KEY` (or `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`; legacy `NEXT_PUBLIC_*` aliases are also accepted) are set, forms render the Google reCAPTCHA (or Turnstile) widget and verify server-side (`4s` timeout + circuit breaker). If the external CAPTCHA fails to load or is unreachable, the widget degrades automatically to the built-in signed challenge so legitimate users are never locked out.
- **Built-in fallback challenge:** Issues a `10`-minute HMAC-SHA256 stateless arithmetic challenge at `/api/security/challenge` with single-use nonce replay tracking, invisible honeypot trap, minimum dwell delay (`700ms`), and per-IP rate limiting across:
  - Client & Worker Registration (`/api/auth/register-preflight`)
  - User Login & Forgot Password (`/api/auth/[...path]`)
  - Admin Login (`loginAdminEmployee` + 5-attempt / 15-minute `audit_logs` lockout)

## Enabling an Optional External AI Provider

Set in `.env.local` or deployment environment variables (never commit secrets):

```text
AI_ASSIST_ENABLED=true
AI_PROVIDER_API_KEY=<server-side key>
AI_PROVIDER_BASE_URL=https://api.openai.com/v1
AI_MODEL=<model name>
```
