import { sql } from "@/lib/db";

/**
 * Deletes an unverified, incomplete Neon Auth account only when no application
 * profile row exists in `public.users`. Safe rollback for failed/aborted signups.
 */
export async function purgeIncompleteNeonAuthUser({
  userId,
  email,
}: {
  userId?: string | null;
  email?: string | null;
}) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanUserId = typeof userId === "string" && userId !== "00000000-0000-4000-8000-000000000000"
    ? userId
    : "";

  if (!cleanUserId && !normalizedEmail) {
    return false;
  }

  const existingAppUsers = await sql`
    SELECT id
    FROM users
    WHERE (${cleanUserId || null}::uuid IS NOT NULL AND id = ${cleanUserId || null}::uuid)
       OR (${normalizedEmail || null}::text IS NOT NULL AND lower(email) = ${normalizedEmail || null})
    LIMIT 1
  `;

  if (existingAppUsers.length > 0) {
    return false;
  }

  const neonUsers = await sql`
    SELECT id, email, "emailVerified"
    FROM neon_auth.user
    WHERE (${cleanUserId || null}::uuid IS NOT NULL AND id = ${cleanUserId || null}::uuid)
       OR (${normalizedEmail || null}::text IS NOT NULL AND lower(email) = ${normalizedEmail || null})
    LIMIT 1
  `;

  const target = neonUsers[0];
  if (!target || target.emailVerified) {
    return false;
  }

  const targetId = String(target.id);
  const targetEmail = String(target.email || normalizedEmail).trim().toLowerCase();

  await sql.transaction([
    sql`DELETE FROM neon_auth.session WHERE "userId" = ${targetId}`,
    sql`DELETE FROM neon_auth.account WHERE "userId" = ${targetId}`,
    sql`DELETE FROM neon_auth.verification WHERE lower(identifier) = ${targetEmail}`,
    sql`DELETE FROM neon_auth.user WHERE id = ${targetId}`,
  ]);

  return true;
}

/**
 * Deletes an entire user account across both application tables and `neon_auth.*`
 * inside a single atomic transaction. Call only after checking business blockers.
 */
export async function hardDeleteUserAcrossAuthAndApp({
  userId,
  email,
}: {
  userId: string;
  email?: string | null;
}) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  await sql.transaction([
    sql`DELETE FROM community_comments WHERE post_id IN (SELECT id FROM community_posts WHERE user_id = ${userId})`,
    sql`DELETE FROM community_likes WHERE post_id IN (SELECT id FROM community_posts WHERE user_id = ${userId})`,
    sql`DELETE FROM community_flags WHERE post_id IN (SELECT id FROM community_posts WHERE user_id = ${userId})`,
    sql`DELETE FROM community_comments WHERE user_id = ${userId}`,
    sql`DELETE FROM community_likes WHERE user_id = ${userId}`,
    sql`DELETE FROM community_flags WHERE user_id = ${userId}`,
    sql`DELETE FROM community_posts WHERE user_id = ${userId}`,
    sql`DELETE FROM saved_workers WHERE client_id = ${userId} OR worker_id = ${userId}`,
    sql`DELETE FROM notifications WHERE user_id = ${userId}`,
    sql`DELETE FROM contract_setups WHERE user_id = ${userId}`,
    sql`DELETE FROM verification_attempts WHERE account_user_id = ${userId}`,
    sql`DELETE FROM verification_events WHERE account_user_id = ${userId}`,
    sql`DELETE FROM worker_training_certificates WHERE worker_user_id = ${userId}`,
    sql`DELETE FROM worker_profiles WHERE user_id = ${userId}`,
    sql`DELETE FROM client_profiles WHERE user_id = ${userId}`,
    sql`UPDATE audit_logs SET user_id = NULL WHERE user_id = ${userId}`,
    sql`UPDATE disputes SET admin_id = NULL WHERE admin_id = ${userId}`,
    sql`DELETE FROM users WHERE id = ${userId}`,
    sql`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`,
    sql`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`,
    ...(normalizedEmail
      ? [sql`DELETE FROM neon_auth.verification WHERE lower(identifier) = ${normalizedEmail}`]
      : []),
    sql`DELETE FROM neon_auth.user WHERE id = ${userId}`,
  ]);
}
