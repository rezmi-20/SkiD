# Semantic worker search — design

Status: design only, not implemented. Stacked context: PR #3
(`feat/ai-phase1-resilience`). Implementation waits for Remedan's go-ahead
and an embedding provider choice.

## Problem with today's search

`GET /api/workers` (`app/api/workers/route.ts`) matches the whole query
string as a substring (`LIKE %query%`) against name, district, bio and
skills. So:

- "someone to fix my leaking roof" finds nobody, even if a house-finishing
  worker's bio says "roof repair and waterproofing".
- Amharic/Afaan Oromoo queries only match bios written in the same language
  with the same words.
- Results order by availability, distance, rating — relevance to the
  request is not scored at all.

What must not change: only verified, approved, non-suspended workers with
complete Fayda records are listed; location/avatar privacy rules; honest
ratings (NULL until rated); category, distance, rating and availability
filters stay hard filters.

## Design: hybrid search, semantic as expansion + re-ranking

Semantic search never replaces the safety filters. It does two things:

1. **Candidate expansion** — when keyword matching returns few results,
   vector similarity over worker profile embeddings adds candidates whose
   meaning matches the request.
2. **Re-ranking** — within the filtered candidate set, a blended score
   orders results: semantic similarity, keyword match, distance,
   availability, real rating/completed jobs.

If the embedding provider is down, unconfigured, or the flag is off, search
behaves exactly as today. Same provider-failure rule as the AI assistant:
degraded, never discontinued.

## Data model

Separate table, so profile writes never block on embeddings and models can
be versioned:

```sql
CREATE EXTENSION IF NOT EXISTS vector;  -- pgvector on Neon; verify plan support first

CREATE TABLE worker_embeddings (
  user_id     text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  model       text NOT NULL,             -- embedding model id, for versioning
  dimensions  int  NOT NULL,
  embedding   vector NOT NULL,           -- dimension fixed per model
  source_hash text NOT NULL,             -- hash of embedded text; skip re-embed if unchanged
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX worker_embeddings_hnsw
  ON worker_embeddings USING hnsw (embedding vector_cosine_ops);
```

Embedded text per worker (public profile fields only):

```text
Trade/skills: <skills joined>
Bio: <bio>
District: <district>
```

Never embedded or sent to the provider: FIN (any form), Fayda documents,
phone, email, exact coordinates, payment data. Name is excluded too —
name search stays keyword, embeddings are about the work.

## Indexing pipeline

- **Backfill script** (`scripts/backfill-worker-embeddings.mjs`): embeds all
  currently listed workers in batches, resumable via `source_hash`.
- **On profile update**: after bio/skills/district save, fire-and-forget
  re-embed if the hash changed. Failure leaves the old embedding (stale is
  acceptable) and logs; it never fails the profile save.
- **On suspension/unverification**: no delete needed — the search query's
  hard filters already exclude them; embedding row is removed with the user
  via cascade.
- **Model change**: new model id → backfill into the same table with the new
  dimensions, flip `EMBEDDING_MODEL`, old rows overwritten per worker.
  Queries only compare vectors from the configured model.

## Query path

```text
GET /api/workers?query=... (existing params unchanged)
  1. Hard filters as today (verified/approved/not suspended + user filters)
  2. Keyword candidates as today (LIKE)
  3. If SEMANTIC_SEARCH_ENABLED and provider configured and query non-empty:
       embed query (timeout 3s, circuit breaker, redaction first)
       vector candidates: cosine similarity top 50 within hard filters
     else: keyword only (today's behaviour)
  4. Merge, dedupe, blend score, LIMIT 50
  5. Response adds per-worker `match_reason` (e.g. matched skill) and
     top-level `search_mode: "hybrid" | "keyword"` for honest labelling
```

Blended score (starting weights, tuned by evaluation below):

```text
score = 0.45 * semantic_similarity
      + 0.20 * keyword_match (exact skill > bio substring)
      + 0.15 * distance_score (1 at 0km → 0 at maxDistance)
      + 0.10 * availability (available 1, busy 0.5, offline 0)
      + 0.10 * reputation (real rating + completed jobs; unrated = neutral 0.5, never fabricated)
```

Query embeddings are cached in-memory by normalised query text (bounded,
short TTL) — repeated searches ("plumber", "ቧንቧ") cost one provider call.

## Provider choice (decision needed)

Requirements: multilingual embeddings with real Amharic and Afaan Oromoo
quality, OpenAI-compatible or simple REST, low cost per 1k tokens (profile
texts are short; query volume is the driver). Candidates to evaluate with
the test set below before committing — do not choose on marketing claims
about language support. Env mirrors the assistant:
`EMBEDDING_PROVIDER_API_KEY`, `EMBEDDING_PROVIDER_BASE_URL`,
`EMBEDDING_MODEL`, plus `SEMANTIC_SEARCH_ENABLED` kill switch.

## Evaluation before launch

Build a fixed test set first: ~40 realistic requests across en/am/om
("fix leaking roof", "ጣራዬ እየፈሰሰ ነው", "sinkii koo ni dhangala'a", …) with
the expected trade for each. Measure:

- Recall: expected-trade workers in top 10, hybrid vs keyword-only.
- No regression: exact skill/name searches return the same top results.
- Latency: p95 added time from query embedding (budget < 400ms).
- Safety: unverified/suspended workers never appear in either mode.

Launch gate: hybrid beats keyword on recall with no safety/latency
regression, in shadow mode first (compute scores, log, don't reorder),
then reorder behind the flag.

## Rollout order

1. Verify pgvector availability on the Neon plan; migration for
   `worker_embeddings`.
2. Embedding client in `lib/embeddings.ts` reusing
   `lib/provider-resilience.ts` (timeout, circuit breaker, redaction).
3. Backfill script + profile-update hook.
4. Hybrid query path behind `SEMANTIC_SEARCH_ENABLED=false` default.
5. Evaluation set, shadow mode, then enable.
6. UI: `match_reason` on worker cards ("Matches: roof repair"), trilingual.

## Open decisions for Remedan

- Embedding provider + model + budget cap (after evaluation).
- Whether semantic expansion may show workers outside the chosen category
  chip when keyword results are empty (recommended: yes, labelled).
- Minimum similarity threshold below which semantic candidates are dropped
  rather than padding results with weak matches (recommended: start 0.35,
  tune on the test set).
