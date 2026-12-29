import { sql } from "@/lib/db";

/**
 * Deletes an unverified, incomplete Neon Auth account only when no application
 * profile row exists in `public.users`. Safe rollback for failed/aborted signups.
 */
export async function purgeIncompleteNeonAuthUser({
  userId,
  email,
  allowSocialOnlyWithoutAppUser = false,
  allowCredentialWithoutAppUser = false,
}: {
  userId?: string | null;
  email?: string | null;
  allowSocialOnlyWithoutAppUser?: boolean;
  allowCredentialWithoutAppUser?: boolean;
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
  if (!target) {
    return false;
  }

  const targetId = String(target.id);
  let canPurge = !target.emailVerified || allowCredentialWithoutAppUser;
  if (!canPurge && allowSocialOnlyWithoutAppUser) {
    const providerRows = await sql`
      SELECT "providerId"
      FROM neon_auth.account
      WHERE "userId" = ${targetId}
    `;
    const hasCredentialProvider = providerRows.some((row: any) => row.providerId === "credential");
    canPurge = !hasCredentialProvider;
  }

  if (!canPurge) {
    return false;
  }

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
    sql`DELETE FROM community_post_votes WHERE post_id IN (SELECT id FROM community_posts WHERE user_id = ${userId})`,
    sql`DELETE FROM community_comments WHERE user_id = ${userId}`,
    sql`DELETE FROM community_likes WHERE user_id = ${userId}`,
    sql`DELETE FROM community_flags WHERE user_id = ${userId}`,
    sql`DELETE FROM community_post_votes WHERE user_id = ${userId}`,
    sql`DELETE FROM community_posts WHERE user_id = ${userId}`,
    sql`DELETE FROM saved_workers WHERE client_id = ${userId} OR worker_id = ${userId}`,
    sql`DELETE FROM notifications WHERE user_id = ${userId}`,
    sql`DELETE FROM contract_setups WHERE user_id = ${userId}`,
    sql`DELETE FROM conversations WHERE (client_id = ${userId} OR worker_id = ${userId}) AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = conversations.id)`,
    sql`DELETE FROM verification_attempts WHERE account_user_id = ${userId}`,
    sql`DELETE FROM worker_avatar_change_requests WHERE worker_user_id = ${userId}`,
    sql`DELETE FROM admin_user_messages WHERE sender_user_id = ${userId}`,
    sql`DELETE FROM admin_user_threads WHERE user_id = ${userId}`,
    sql`DELETE FROM support_attachments WHERE uploaded_by = ${userId}`,
    sql`DELETE FROM support_tickets WHERE owner_id = ${userId}`,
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

/**
 * Frees an email/phone and deletes Neon Auth credentials for an unverified,
 * incomplete account that already has append-only `verification_events` rows,
 * archiving the placeholder `users` row without violating the append-only trigger.
 */
export async function archiveIncompleteUserWithVerificationHistory({
  userId,
  email,
}: {
  userId: string;
  email?: string | null;
}) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const archivedEmail = `archived-${userId.slice(0, 8)}-${Date.now()}@direskill.invalid`;

  await sql.transaction([
    sql`DELETE FROM notifications WHERE user_id = ${userId}`,
    sql`DELETE FROM saved_workers WHERE client_id = ${userId} OR worker_id = ${userId}`,
    sql`DELETE FROM contract_setups WHERE user_id = ${userId}`,
    sql`DELETE FROM conversations WHERE (client_id = ${userId} OR worker_id = ${userId}) AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = conversations.id)`,
    sql`DELETE FROM worker_avatar_change_requests WHERE worker_user_id = ${userId}`,
    sql`DELETE FROM worker_training_certificates WHERE worker_user_id = ${userId}`,
    sql`UPDATE client_profiles SET full_name = 'Archived Account', avatar_url = NULL, fayda_doc_url = NULL, fin_encrypted = NULL, fin_encryption_key_id = NULL, fin_fingerprint = NULL, fin_last4 = NULL, is_verified = false, verification_status = 'revoked' WHERE user_id = ${userId}`,
    sql`UPDATE worker_profiles SET full_name = 'Archived Account', avatar_url = NULL, fayda_doc_url = NULL, fin_encrypted = NULL, fin_encryption_key_id = NULL, fin_fingerprint = NULL, fin_last4 = NULL, bio = NULL, is_verified = false, verification_status = 'revoked' WHERE user_id = ${userId}`,
    sql`UPDATE users SET email = ${archivedEmail}, phone = NULL, password_hash = 'archived_account', is_suspended = true WHERE id = ${userId}`,
    sql`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`,
    sql`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`,
    ...(normalizedEmail
      ? [sql`DELETE FROM neon_auth.verification WHERE lower(identifier) = ${normalizedEmail}`]
      : []),
    sql`DELETE FROM neon_auth.user WHERE id = ${userId}`,
  ]);

  return archivedEmail;
}

/**
 * Purges an unverified registration (including any `users`/profile rows created
 * before OTP completion) ONLY when `emailVerified = false` and there are zero
 * immutable verification events or platform business records.
 */
export async function purgeUnverifiedSignupByEmailOrPhone({
  userId,
  email,
  phone,
}: {
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
}) {
  const cleanUserId =
    typeof userId === "string" &&
    userId !== "00000000-0000-4000-8000-000000000000" &&
    /^[0-9a-f-]{36}$/i.test(userId)
      ? userId
      : "";
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const normalizedPhone = typeof phone === "string" ? phone.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, "") : "";
  if (!cleanUserId && !normalizedEmail && !normalizedPhone) return false;

  const candidates = await sql`
    SELECT u.id, u.email, nu.id AS neon_id, nu."emailVerified" AS email_verified
    FROM users u
    LEFT JOIN neon_auth.user nu ON nu.id = u.id OR lower(nu.email) = lower(u.email)
    WHERE (
      (${cleanUserId || null}::uuid IS NOT NULL AND u.id = ${cleanUserId || null}::uuid)
      OR (${normalizedEmail || null}::text IS NOT NULL AND lower(u.email) = ${normalizedEmail || null})
      OR (${normalizedPhone || null}::text IS NOT NULL AND (u.phone = ${normalizedPhone || null} OR u.phone = ${normalizedPhone ? `0${normalizedPhone}` : null}))
    )
      AND (nu.id IS NULL OR nu."emailVerified" = false)
    LIMIT 2
  `;

  let purgedAny = false;
  for (const candidate of candidates) {
    const candidateUserId = String(candidate.id);
    const counts = await sql`
      SELECT
        (SELECT COUNT(*)::int FROM verification_events WHERE account_user_id = ${candidateUserId}) AS ve,
        (SELECT COUNT(*)::int FROM jobs WHERE client_id = ${candidateUserId} OR worker_id = ${candidateUserId}) AS jobs,
        (SELECT COUNT(*)::int FROM contract_signatures WHERE user_id = ${candidateUserId}) AS sigs,
        (SELECT COUNT(*)::int FROM ratings WHERE rater_id = ${candidateUserId} OR rated_id = ${candidateUserId}) AS ratings,
        (SELECT COUNT(*)::int FROM conversations WHERE client_id = ${candidateUserId} OR worker_id = ${candidateUserId}) AS convs,
        (SELECT COUNT(*)::int FROM messages WHERE sender_id = ${candidateUserId}) AS msgs,
        (SELECT COUNT(*)::int FROM disputes WHERE client_id = ${candidateUserId} OR worker_id = ${candidateUserId}) AS disputes
    `;
    const c = counts[0] || {};
    const hasRecords = Object.values(c).some((v) => Number(v) > 0);
    if (!hasRecords) {
      await hardDeleteUserAcrossAuthAndApp({ userId: candidateUserId, email: String(candidate.email || "") });
      if (candidate.neon_id && String(candidate.neon_id) !== candidateUserId) {
        await purgeIncompleteNeonAuthUser({
          userId: String(candidate.neon_id),
          email: String(candidate.email || ""),
        });
      }
      purgedAny = true;
    }
  }

  return purgedAny;
}
