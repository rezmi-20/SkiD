# Hybrid Semantic Worker Search — Design

Status: **design only** (safe to implement after `pgvector` and embedding evaluation).

## Goal

Let clients search in plain Dire Dawa language across English, Amharic, and Afaan Oromoo (`"my kitchen sink is leaking"`, `"ቧንቧ እየፈሰሰ ነው"`, `"sinkii koo ni dhangala'a"`) and match verified workers whose profiles describe the underlying trade even when exact keywords differ.

## Non-Negotiable Constraints

1. **Verification & safety filters first:** Unverified, pending, suspended, or unavailable workers must never be surfaced by semantic similarity.
2. **Fallback to keyword search:** Embedding failure, timeout (`3s`), or open circuit degrades silently to existing PostgreSQL `LIKE` keyword search.
3. **No fabricated scores or PII in embeddings:** Only public trade skills, bio, and district are embedded; FIN, Fayda docs, phone, email, and exact coordinates never leave the database.

## Storage Design (`uuid` FK matching `users.id`)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE worker_embeddings (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  model       text NOT NULL,
  dimensions  int  NOT NULL,
  embedding   vector NOT NULL,
  source_hash text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX worker_embeddings_hnsw
  ON worker_embeddings USING hnsw (embedding vector_cosine_ops);
```

## Rollout Checklist

1. Confirm `pgvector` extension availability on Neon plan and apply migration.
2. Implement embedding wrapper in `lib/embeddings.ts` reusing `lib/provider-resilience.ts`.
3. Build ~40-query `en`/`am`/`om` evaluation test set comparing hybrid vs keyword recall and latency (`< 400ms` p95 budget).
4. Enable behind `SEMANTIC_SEARCH_ENABLED=false` feature flag + shadow logging first.
