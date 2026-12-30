"use server";

import { sql } from "@/lib/db";
import { auth } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { isTrustedUploadReference } from "@/lib/security";
import { maskFinLast4, protectFaydaDocument, protectFin, validateFin } from "@/lib/fin-protection";
import { getClientIdentityColumns, getClientIdentityStatus, toClientDisplayStatus, validateClientIdentityDocument } from "@/lib/client-verification";
import { recordVerificationSubmission } from "@/lib/verification-operations";
import { hasCompleteWorkerIdentity, toWorkerDisplayStatus } from "@/lib/worker-verification";
import { z } from "zod";
import { detectFileType } from "@/lib/file-signatures";
import { TEXT_ONLY_NAME_REGEX } from "@/lib/input-validation";

const optionalText = (max: number) => z.string().max(max).optional();
const profileUpdateSchema = z.object({
  fullName: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .min(2)
        .max(120)
        .regex(TEXT_ONLY_NAME_REGEX, "Full name must contain letters only."),
    ])
    .optional(),
  email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional(),
  phone: z.union([z.literal(""), z.string().trim().regex(/^\+?[0-9]{9,15}$/, "Phone must contain digits only.")]).optional(),
  faydaFinNumber: z.union([z.literal(""), z.string().regex(/^\d{12}$/)]).optional(),
  fin: z.union([z.literal(""), z.string().regex(/^\d{12}$/)]).optional(),
  faydaDocDataUrl: z.string().max(7_000_000).optional(),
  faydaDocUrl: z.string().max(7_000_000).optional(),
  faydaDocName: optionalText(255),
  bio: optionalText(5000),
  skills: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  gender: optionalText(40),
  dateOfBirth: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  district: optionalText(120),
  hourlyRate: z.number().finite().min(0).max(10_000_000).optional(),
  avatarUrl: z.string().max(7_000_000).optional(),
}).strict();

function maskDeprecatedIdentity(value: unknown) {
  const fan = String(value || "").trim();
  if (!fan) return null;
  if (fan.length <= 6) return `${fan.slice(0, 2)}••${fan.slice(-2)}`;
  return `${fan.slice(0, 6)}••••••••${fan.slice(-2)}`;
}

export async function getProfileData() {
  const session = await auth();
  if (!session?.user) return null;

  const userId = session.user.id;
  const role = (session.user as any).role;

  try {
    const userRows = await sql`SELECT email, phone, is_suspended FROM users WHERE id = ${userId}`;
    const user = userRows[0];

    let profile;
    let avatarChangeRequest: any = null;
    if (role === "worker") {
      const rows = await sql`SELECT * FROM worker_profiles WHERE user_id = ${userId}`;
      profile = rows[0];
      const avatarRequests = await sql`
        SELECT status, review_reason, created_at
        FROM worker_avatar_change_requests
        WHERE worker_user_id = ${userId}
        ORDER BY created_at DESC
        LIMIT 1
      `;
      avatarChangeRequest = avatarRequests[0] ?? null;
    } else {
      const rows = await sql`SELECT * FROM client_profiles WHERE user_id = ${userId}`;
      profile = rows[0];
    }

    const clientIdentity = role === "client" ? await getClientIdentityStatus(userId) : null;
    const workerIdentityComplete = role === "worker" && profile
      ? hasCompleteWorkerIdentity({
          documentRef: profile.fayda_doc_url,
          finLast4: profile.fin_last4,
          finEncrypted: profile.fin_encrypted,
        })
      : true;
    const workerDisplayStatus = role === "worker" && profile
      ? toWorkerDisplayStatus(profile.verification_status, profile.is_verified, user?.is_suspended, workerIdentityComplete)
      : null;
    const safeProfile = profile
      ? {
          ...profile,
          verification_status: workerDisplayStatus ?? clientIdentity?.status ?? profile.verification_status,
          is_verified: role === "worker" ? Boolean(profile.is_verified && workerIdentityComplete) : clientIdentity?.isVerified ?? profile.is_verified,
          fayda_fan_number: undefined,
          fin_encrypted: undefined,
          fin_fingerprint: undefined,
          fin_encryption_key_id: undefined,
          fayda_doc_url: undefined,
          masked_fin: maskFinLast4(profile.fin_last4),
          has_fin: Boolean(profile.fin_last4),
          has_fayda_doc: Boolean(profile.fayda_doc_url),
          identity_complete: role === "worker" ? workerIdentityComplete : undefined,
          avatar_change_request_status: avatarChangeRequest?.status ?? null,
          avatar_change_request_reason: avatarChangeRequest?.review_reason ?? null,
        }
      : profile;

    return {
      ...user,
      ...safeProfile,
      role
    };
  } catch (error) {
    console.error("[GET_PROFILE_ERROR]", error);
    return null;
  }
}

export async function updateProfile(input: unknown) {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Unauthorized" };

  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid profile details." };
  const data = parsed.data;

  const targetUserId = session.user.id;
  const targetRole = session.user.role;
  if (targetRole !== "client" && targetRole !== "worker") {
    return { success: false, error: "Forbidden" };
  }
  if (data.avatarUrl && !isTrustedUploadReference(data.avatarUrl, { allowDataImage: true })) {
    return { success: false, error: "Profile photo must use a supported upload." };
  }
  if (data.avatarUrl?.startsWith("data:")) {
    const match = data.avatarUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/i);
    if (!match || Buffer.byteLength(match[2], "base64") > 250 * 1024 ||
        detectFileType(Buffer.from(match[2], "base64")) !== `image/${match[1].toLowerCase()}`) {
      return { success: false, error: "Profile photo content is invalid or too large." };
    }
  }
  const clientColumns = targetRole === "client" ? await getClientIdentityColumns() : null;

  try {
    // 1. Fetch current verification status
    let currentProfile;
    if (targetRole === "worker") {
      const rows = await sql`SELECT is_verified, full_name, avatar_url FROM worker_profiles WHERE user_id = ${targetUserId}`;
      currentProfile = rows[0];
    } else {
      const rows = await sql`
        SELECT is_verified, full_name, avatar_url, verification_status
        FROM client_profiles
        WHERE user_id = ${targetUserId}
      `;
      currentProfile = rows[0];
    }

    const clientIdentity = targetRole === "client" ? await getClientIdentityStatus(targetUserId) : null;
    const isVerified = targetRole === "client" ? Boolean(clientIdentity?.isVerified) : Boolean(currentProfile?.is_verified);
    const currentVerificationStatus = clientIdentity?.status ?? toClientDisplayStatus(currentProfile?.verification_status, currentProfile?.is_verified);
    const submittedFin = data.faydaFinNumber ?? data.fin;
    const submittedClientDoc = data.faydaDocDataUrl ?? data.faydaDocUrl;
    const hasSubmittedFin = typeof submittedFin === "string" && submittedFin.trim().length > 0;
    const hasSubmittedClientDoc = typeof submittedClientDoc === "string" && submittedClientDoc.trim().length > 0;

    if (targetRole === "client" && (hasSubmittedFin || hasSubmittedClientDoc) && !(hasSubmittedFin && hasSubmittedClientDoc)) {
      return { success: false, error: "Submit both your 12-digit FIN and Fayda ID image together." };
    }

    if (targetRole === "client" && hasSubmittedFin && hasSubmittedClientDoc) {
      if (currentVerificationStatus === "pending") {
        return { success: false, error: "A verification request is already pending." };
      }
      if (currentVerificationStatus === "approved") {
        return { success: false, error: "Your Fayda identity is already verified." };
      }
      if (currentVerificationStatus === "suspended") {
        return { success: false, error: "This account cannot submit Fayda verification while identity access is restricted." };
      }
    }

    if (targetRole === "client" && hasSubmittedClientDoc) {
      const docValidation = validateClientIdentityDocument(submittedClientDoc);
      if (!docValidation.ok) {
        return { success: false, error: docValidation.error };
      }
    }

    const normalizedFin = hasSubmittedFin ? validateFin(submittedFin) : null;

    if (hasSubmittedFin && !normalizedFin) {
      return { success: false, error: "FIN must be exactly 12 digits." };
    }

    const protectedFin = normalizedFin ? protectFin(normalizedFin, targetUserId, "profile") : null;
    const protectedClientDocument = targetRole === "client" && hasSubmittedClientDoc
      ? protectFaydaDocument(submittedClientDoc, targetUserId, "client")
      : null;

    // 2. Update Users table (email/phone always editable for now, or follow system rules)
    if (data.email || data.phone) {
        await sql`
          UPDATE users 
          SET 
            email = COALESCE(${data.email}, email),
            phone = COALESCE(${data.phone}, phone)
          WHERE id = ${targetUserId}
        `;
    }

    // 3. Update Profile tables
    if (targetRole === "worker") {
      await sql`
        UPDATE worker_profiles 
        SET 
          full_name = ${isVerified ? currentProfile.full_name : data.fullName},
          avatar_url = ${currentProfile.avatar_url},
          bio = ${data.bio},
          skills = ${data.skills},
          gender = ${data.gender},
          date_of_birth = ${data.dateOfBirth ? new Date(data.dateOfBirth) : null},
          district = ${data.district},
          hourly_rate = ${data.hourlyRate},
          fin_encrypted = COALESCE(${protectedFin?.finEncrypted ?? null}, fin_encrypted),
          fin_encryption_key_id = COALESCE(${protectedFin?.finEncryptionKeyId ?? null}, fin_encryption_key_id),
          fin_fingerprint = COALESCE(${protectedFin?.finFingerprint ?? null}, fin_fingerprint),
          fin_last4 = COALESCE(${protectedFin?.finLast4 ?? null}, fin_last4),
          verification_status = CASE WHEN ${Boolean(protectedFin)} THEN 'pending' ELSE verification_status END,
          is_verified = CASE WHEN ${Boolean(protectedFin)} THEN false ELSE is_verified END
        WHERE user_id = ${targetUserId}
      `;
    } else {
      if (clientColumns?.has("verification_status")) {
        await sql`
          UPDATE client_profiles
          SET
            full_name = ${isVerified ? currentProfile.full_name : data.fullName},
            avatar_url = ${isVerified ? currentProfile.avatar_url : data.avatarUrl},
            fin_encrypted = COALESCE(${protectedFin?.finEncrypted ?? null}, fin_encrypted),
            fin_encryption_key_id = COALESCE(${protectedFin?.finEncryptionKeyId ?? null}, fin_encryption_key_id),
            fin_fingerprint = COALESCE(${protectedFin?.finFingerprint ?? null}, fin_fingerprint),
            fin_last4 = COALESCE(${protectedFin?.finLast4 ?? null}, fin_last4),
            fayda_doc_url = COALESCE(${protectedClientDocument}, fayda_doc_url),
            verification_status = CASE WHEN ${Boolean(protectedFin)} THEN 'pending' ELSE verification_status END,
            is_verified = CASE WHEN ${Boolean(protectedFin)} THEN false ELSE is_verified END
          WHERE user_id = ${targetUserId}
        `;
      } else {
        await sql`
          UPDATE client_profiles
          SET
            full_name = ${isVerified ? currentProfile.full_name : data.fullName},
            avatar_url = ${isVerified ? currentProfile.avatar_url : data.avatarUrl},
            fin_encrypted = COALESCE(${protectedFin?.finEncrypted ?? null}, fin_encrypted),
            fin_encryption_key_id = COALESCE(${protectedFin?.finEncryptionKeyId ?? null}, fin_encryption_key_id),
            fin_fingerprint = COALESCE(${protectedFin?.finFingerprint ?? null}, fin_fingerprint),
            fin_last4 = COALESCE(${protectedFin?.finLast4 ?? null}, fin_last4),
            fayda_doc_url = COALESCE(${protectedClientDocument}, fayda_doc_url),
            is_verified = CASE WHEN ${Boolean(protectedFin)} THEN false ELSE is_verified END
          WHERE user_id = ${targetUserId}
        `;
      }

      if (protectedFin) {
        await recordVerificationSubmission("client", targetUserId, protectedClientDocument, protectedFin.finLast4);
        await sql`
          INSERT INTO audit_logs (user_id, action, details)
          VALUES (
            ${session.user.id},
            'client_verification_submitted',
            ${JSON.stringify({
              userId: targetUserId,
              oldStatus: currentVerificationStatus,
              newStatus: "pending",
              source: "profile_settings",
              timestamp: new Date().toISOString(),
            })}
          )
        `;
      }
    }

    revalidatePath(`/${targetRole}/profile`);
    revalidatePath(`/${targetRole}/profile/settings`);
    if (targetRole === "client" && protectedFin) {
      revalidatePath("/client/contract-setup");
      revalidatePath("/client/contracts");
    }
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[UPDATE_PROFILE_ERROR]", message);
    if (
      message.includes("FIN encryption key is not configured") ||
      message.includes("FIN_HMAC_KEY is not configured") ||
      message.includes("FIN_ENCRYPTION_KEY")
    ) {
      return {
        success: false,
        error: "Fayda verification security keys are not configured for this local environment.",
      };
    }
    return { success: false, error: "Failed to update profile" };
  }
}

export async function submitClientIdentityVerification(input: {
  faydaFinNumber: string;
  faydaDocDataUrl: string;
}) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "client") {
    return { success: false, error: "Unauthorized" };
  }

  const targetUserId = session.user.id;
  const normalizedFin = validateFin(input?.faydaFinNumber);
  if (!normalizedFin) {
    return { success: false, error: "FIN must be exactly 12 digits." };
  }

  const docValidation = validateClientIdentityDocument(input?.faydaDocDataUrl);
  if (!docValidation.ok) {
    return { success: false, error: docValidation.error };
  }

  try {
    const clientIdentity = await getClientIdentityStatus(targetUserId);
    const currentStatus = clientIdentity.status;
    if (currentStatus === "pending") {
      return { success: false, error: "A verification request is already pending." };
    }
    if (currentStatus === "approved") {
      return { success: false, error: "Your Fayda identity is already verified." };
    }
    if (currentStatus === "suspended") {
      return { success: false, error: "This account cannot submit Fayda verification while identity access is restricted." };
    }

    const clientColumns = await getClientIdentityColumns();
    const protectedFin = protectFin(normalizedFin, targetUserId, "profile");
    const protectedDoc = protectFaydaDocument(input.faydaDocDataUrl, targetUserId, "client");

    if (clientColumns.has("verification_status")) {
      await sql`
        UPDATE client_profiles
        SET fin_encrypted = ${protectedFin.finEncrypted},
            fin_encryption_key_id = ${protectedFin.finEncryptionKeyId},
            fin_fingerprint = ${protectedFin.finFingerprint},
            fin_last4 = ${protectedFin.finLast4},
            fayda_doc_url = ${protectedDoc},
            verification_status = 'pending',
            is_verified = false
        WHERE user_id = ${targetUserId}
      `;
    } else {
      await sql`
        UPDATE client_profiles
        SET fin_encrypted = ${protectedFin.finEncrypted},
            fin_encryption_key_id = ${protectedFin.finEncryptionKeyId},
            fin_fingerprint = ${protectedFin.finFingerprint},
            fin_last4 = ${protectedFin.finLast4},
            fayda_doc_url = ${protectedDoc},
            is_verified = false
        WHERE user_id = ${targetUserId}
      `;
    }

    await recordVerificationSubmission("client", targetUserId, protectedDoc, protectedFin.finLast4);
    await sql`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (
        ${targetUserId},
        'client_verification_submitted',
        ${JSON.stringify({
          userId: targetUserId,
          oldStatus: currentStatus,
          newStatus: "pending",
          source: "contract_gate",
          timestamp: new Date().toISOString(),
        })}
      )
    `.catch(() => undefined);

    revalidatePath("/client/contract-setup");
    revalidatePath("/client/contracts");
    revalidatePath("/client/profile");
    revalidatePath("/client/profile/settings");
    return { success: true, maskedFin: maskFinLast4(protectedFin.finLast4) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[SUBMIT_CLIENT_VERIFICATION_ERROR]", message);
    if (
      message.includes("FIN encryption key is not configured") ||
      message.includes("FIN_HMAC_KEY is not configured") ||
      message.includes("FIN_ENCRYPTION_KEY")
    ) {
      return {
        success: false,
        error: "Fayda verification security keys are not configured for this environment.",
      };
    }
    return { success: false, error: "Failed to submit Fayda verification. Please try again." };
  }
}

export async function resubmitVerification(faydaDocUrl: string, faydaFinNumber?: string) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "worker") {
    return { success: false, error: "Unauthorized" };
  }

  const submittedDocument = validateClientIdentityDocument(faydaDocUrl);
  // Re-verification documents contain national ID data. Accept only validated
  // inline image/PDF data so they are encrypted at rest instead of storing a
  // publicly reachable third-party asset URL.
  if (!submittedDocument.ok || submittedDocument.bytes > 3 * 1024 * 1024) {
    return { success: false, error: "Invalid Fayda document reference" };
  }

  const normalizedFin = validateFin(faydaFinNumber);
  if (!normalizedFin) {
    return { success: false, error: "FIN must be exactly 12 digits." };
  }

  try {
    const currentRows = await sql`
      SELECT
        wp.verification_status,
        wp.is_verified,
        wp.fayda_doc_url,
        wp.fin_last4,
        wp.fin_encrypted,
        u.is_suspended,
        EXISTS (
          SELECT 1
          FROM verification_attempts va
          WHERE va.account_user_id = wp.user_id
            AND va.account_type = 'worker'
            AND va.is_current = true
            AND va.status = 'pending'
        ) AS has_pending_attempt
      FROM worker_profiles wp
      JOIN users u ON u.id = wp.user_id
      WHERE wp.user_id = ${session.user.id}
      LIMIT 1
    `;
    const current = currentRows[0];
    if (!current) {
      return { success: false, error: "Worker profile not found." };
    }

    const workerIdentityComplete = hasCompleteWorkerIdentity({
      documentRef: current.fayda_doc_url,
      finLast4: current.fin_last4,
      finEncrypted: current.fin_encrypted,
    });
    const currentStatus = current.is_suspended
      ? "suspended"
      : toWorkerDisplayStatus(current.verification_status, current.is_verified, false, workerIdentityComplete);
    if (currentStatus === "suspended") {
      return { success: false, error: "This account cannot submit Fayda verification while suspended." };
    }
    if (currentStatus === "approved") {
      return { success: false, error: "Your Fayda identity is already verified." };
    }
    if (currentStatus === "pending" || current.has_pending_attempt) {
      return { success: false, error: "A verification request is already pending." };
    }
    if (
      currentStatus !== "rejected" &&
      currentStatus !== "resubmission_requested" &&
      currentStatus !== "revoked" &&
      currentStatus !== "incomplete"
    ) {
      return {
        success: false,
        error: "Only incomplete, rejected, resubmission-requested, or revoked verification cases can be submitted here.",
      };
    }

    const protectedFin = protectFin(normalizedFin, session.user.id, "profile");
    const protectedDocument = protectFaydaDocument(faydaDocUrl, session.user.id, "worker");
    const updated = await sql`
      UPDATE worker_profiles 
      SET 
        fayda_doc_url = ${protectedDocument}, 
        fin_encrypted = ${protectedFin.finEncrypted},
        fin_encryption_key_id = ${protectedFin.finEncryptionKeyId},
        fin_fingerprint = ${protectedFin.finFingerprint},
        fin_last4 = ${protectedFin.finLast4},
        verification_status = 'pending',
        is_verified = false
      WHERE user_id = ${session.user.id}
        AND (
          verification_status IN ('rejected', 'resubmission_requested', 'revoked')
          OR (
            verification_status = 'approved'
            AND (
              fayda_doc_url IS NULL
              OR length(fayda_doc_url) = 0
              OR fin_last4 IS NULL
              OR length(fin_last4) <> 4
              OR fin_encrypted IS NULL
              OR length(fin_encrypted) = 0
            )
          )
        )
        AND NOT EXISTS (
          SELECT 1
          FROM verification_attempts va
          WHERE va.account_user_id = ${session.user.id}
            AND va.account_type = 'worker'
            AND va.is_current = true
            AND va.status = 'pending'
        )
      RETURNING user_id
    `;
    if (updated.length === 0) {
      return { success: false, error: "This verification case changed. Reload and try again." };
    }
    const submission = await recordVerificationSubmission("worker", session.user.id, protectedDocument, protectedFin.finLast4);
    if (!submission) {
      return { success: false, error: "A verification request is already pending." };
    }

    await sql`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (
        ${session.user.id},
        'worker_verification_resubmitted',
        ${JSON.stringify({
          userId: session.user.id,
          oldStatus: currentStatus,
          newStatus: "pending",
          attemptId: submission.id,
          attemptNumber: submission.attempt_number,
          timestamp: new Date().toISOString(),
        })}
      )
    `.catch(() => undefined);

    revalidatePath("/worker/pending-verification");
    revalidatePath("/worker/dashboard");
    revalidatePath("/admin/verify");
    revalidatePath(`/admin/verify/${session.user.id}`);
    revalidatePath("/admin/workers");
    return { success: true };
  } catch (error) {
    console.error("[RESUBMIT_VERIFICATION_ERROR]", error instanceof Error ? error.message : "Unknown error");
    return { success: false, error: "Failed to resubmit verification document" };
  }
}

export async function deleteMyAccount(confirmationText: string) {
  const session = await auth();
  if (!session?.user?.id || (session.user.role !== "client" && session.user.role !== "worker")) {
    return { success: false, error: "Unauthorized" };
  }

  if (String(confirmationText || "").trim().toUpperCase() !== "DELETE") {
    return { success: false, error: 'Type DELETE to confirm closing your account.' };
  }

  const userId = session.user.id;
  try {
    const [activeJobs, activeContracts, openDisputes, heldPayments] = await Promise.all([
      sql`
        SELECT COUNT(*)::int AS count
        FROM jobs
        WHERE (client_id = ${userId} OR worker_id = ${userId})
          AND status IN ('pending', 'accepted', 'active', 'in_progress', 'completion_requested', 'payment_pending', 'disputed')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM contracts c
        JOIN jobs j ON j.id = c.job_id
        WHERE (j.client_id = ${userId} OR j.worker_id = ${userId})
          AND c.status IN ('DRAFT', 'READY_FOR_SIGNATURE', 'CLIENT_SIGNED', 'WORKER_SIGNED', 'ACTIVE', 'DISPUTED')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM disputes d
        JOIN jobs j ON j.id = d.job_id
        WHERE (j.client_id = ${userId} OR j.worker_id = ${userId})
          AND d.status NOT IN ('resolved', 'closed', 'dismissed')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM payments p
        JOIN jobs j ON j.id = p.job_id
        WHERE (j.client_id = ${userId} OR j.worker_id = ${userId})
          AND p.status = 'held'
      `,
    ]);

    if (
      Number(activeJobs[0]?.count || 0) > 0 ||
      Number(activeContracts[0]?.count || 0) > 0 ||
      Number(openDisputes[0]?.count || 0) > 0 ||
      Number(heldPayments[0]?.count || 0) > 0
    ) {
      return {
        success: false,
        error: "You cannot close your account while you have active jobs, active contracts, pending payments, or open disputes.",
      };
    }

    // Revoke all active Neon Auth sessions and suspend/anonymize the account safely while preserving any historical financial/contract ledger integrity.
    await sql.transaction([
      sql`DELETE FROM neon_auth.session WHERE "userId" = ${userId}`,
      sql`DELETE FROM neon_auth.account WHERE "userId" = ${userId}`,
      sql`
        UPDATE users
        SET is_suspended = true,
            email = ${`closed-${userId}@closed.direskill.invalid`},
            phone = NULL
        WHERE id = ${userId}
      `,
      sql`
        UPDATE worker_profiles
        SET availability = 'offline'
        WHERE user_id = ${userId}
      `,
      sql`DELETE FROM neon_auth."user" WHERE id = ${userId}`,
    ]);

    return { success: true };
  } catch (error) {
    console.error("[DELETE_MY_ACCOUNT_ERROR]", error instanceof Error ? error.message : "UnknownError");
    return { success: false, error: "Could not close your account right now. Please try again." };
  }
}


