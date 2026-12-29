import { sql } from "@/lib/db";

let schemaEnsured = false;

export async function ensureOnboardingColumns() {
  if (schemaEnsured) return;
  try {
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_pending BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMP`;
    schemaEnsured = true;
  } catch (err) {
    console.warn("[ONBOARDING_SCHEMA_WARN]", err instanceof Error ? err.message : "Unknown");
  }
}

export async function markUserOnboardingPending(userId: string) {
  await ensureOnboardingColumns();
  await sql`
    UPDATE users
    SET onboarding_pending = TRUE
    WHERE id = ${userId}
      AND onboarding_completed_at IS NULL
  `.catch(() => undefined);
}

export async function completeUserOnboarding(userId: string) {
  await ensureOnboardingColumns();
  await sql`
    UPDATE users
    SET onboarding_pending = FALSE,
        onboarding_completed_at = COALESCE(onboarding_completed_at, NOW())
    WHERE id = ${userId}
  `.catch(() => undefined);
}

export async function getUserNeedsOnboarding(userId: string): Promise<boolean> {
  await ensureOnboardingColumns();
  try {
    const rows = await sql`
      SELECT onboarding_pending, onboarding_completed_at
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return false;
    return Boolean(row.onboarding_pending) && !row.onboarding_completed_at;
  } catch {
    return false;
  }
}
