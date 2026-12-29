import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sanitizeText } from "@/lib/sanitize";
import { isTrustedUploadReference } from "@/lib/security";
import { detectFileType } from "@/lib/file-signatures";
import { createNotification } from "@/lib/actions/notifications";
import { protectFaydaDocument, protectFin, revealFaydaDocument, validateFin } from "@/lib/fin-protection";
import { getClientIdentityColumns, validateClientIdentityDocument } from "@/lib/client-verification";
import { recordVerificationSubmission } from "@/lib/verification-operations";
import { purgeIncompleteNeonAuthUser } from "@/lib/auth/account-cleanup";
import { hashCredentialPassword } from "@/lib/auth/credential-password";
import { markUserOnboardingPending } from "@/lib/onboarding";
import { TEXT_ONLY_NAME_REGEX } from "@/lib/input-validation";

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

const registerSchema = z.object({
  email: z.string().email().nullable().or(z.literal("")).optional(),
  password: z.string().optional(),
  role: z.enum(["client", "worker"]),
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name must be 120 characters or fewer")
    .regex(TEXT_ONLY_NAME_REGEX, "Full name must contain letters only"),
  phone: z.string().trim().min(9).regex(/^\+?[0-9]{9,15}$/, "Phone number must contain digits only"),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  district: z.string().optional(),
  skills: z.array(z.string()).optional(),
  faydaDocUrl: z.string().optional(),
  faydaDocDataUrl: z.string().optional(),
  avatarDataUrl: z.string().optional(),
  faydaFinNumber: z.string().optional(),
  bio: z.string().optional(),
  neonUserId: z.string().uuid().optional(),
  rollbackOnFailure: z.boolean().optional(),
});

const MAX_CERTIFICATES = 5;
const MAX_CERTIFICATE_SIZE = 1024 * 1024;
const MAX_CERTIFICATES_TOTAL = 2 * 1024 * 1024;
const MAX_PROFILE_PHOTO_SIZE = 250 * 1024;
// Leave headroom under Vercel's 4.5 MB function payload ceiling.
const MAX_REGISTRATION_BODY_BYTES = 4_000_000;
const CERTIFICATE_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const PROFILE_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function getSafeRegistrationError(error: unknown, stage: string) {
  const candidate = error && typeof error === "object" ? error as { code?: unknown; name?: unknown } : {};
  const code = typeof candidate.code === "string" ? candidate.code : null;
  const name = typeof candidate.name === "string" ? candidate.name : "UnknownError";
  const category = code === "28P01"
    ? "database_authentication_failure"
    : code === "42P01"
      ? "database_schema_missing"
      : code === "23505"
        ? "unique_constraint_conflict"
        : code === "23502"
          ? "required_database_field_missing"
          : code === "23503"
            ? "foreign_key_constraint_failure"
            : name === "NeonDbError"
              ? "database_operation_failure"
              : "registration_operation_failure";

  // Do not log the raw exception: database errors can contain submitted values.
  return { stage, category, code, name };
}

async function toDataUrl(file: File) {
  return `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
}

export async function POST(req: NextRequest) {
  let stage = "request_size_check";
  let rollbackContext: { rollbackOnFailure: boolean; userId: string; email: string } | null = null;
  const maybeRollbackFreshNeonAuth = async () => {
    if (!rollbackContext?.rollbackOnFailure) return;
    await purgeIncompleteNeonAuthUser({
      userId: rollbackContext.userId,
      email: rollbackContext.email,
    }).catch((rollbackErr) => {
      console.warn("[REGISTER_ROLLBACK_WARN]", rollbackErr instanceof Error ? rollbackErr.name : "UnknownError");
    });
  };
  const failJson = async (body: Record<string, unknown>, status: number) => {
    await maybeRollbackFreshNeonAuth();
    return NextResponse.json(body, { status });
  };
  try {
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_REGISTRATION_BODY_BYTES) {
      return NextResponse.json(
        { error: "Registration files are too large when combined. Reduce their size and try again." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }

    stage = "parse_request";
    let body: unknown;
    let profilePhoto: File | null = null;
    let certificateFiles: File[] = [];
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      let form: FormData;
      try {
        form = await req.formData();
      } catch {
        return NextResponse.json({ error: "Registration form data could not be read. Please retry your submission." }, { status: 400 });
      }
      const payload = form.get("payload");
      if (typeof payload !== "string") {
        return NextResponse.json({ error: "Registration details are missing." }, { status: 400 });
      }
      try {
        body = JSON.parse(payload);
      } catch {
        return NextResponse.json({ error: "Registration details must contain valid JSON." }, { status: 400 });
      }
      const photoEntry = form.get("profilePhoto");
      profilePhoto = photoEntry instanceof File ? photoEntry : null;
      certificateFiles = form.getAll("trainingCertificates").filter((entry): entry is File => entry instanceof File);
    } else {
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: "Registration details must contain valid JSON." }, { status: 400 });
      }
    }
    stage = "validate_registration_fields";
    const rawCandidate = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    rollbackContext = {
      rollbackOnFailure: Boolean(rawCandidate.rollbackOnFailure),
      userId: typeof rawCandidate.neonUserId === "string" ? rawCandidate.neonUserId : "",
      email: typeof rawCandidate.email === "string" ? rawCandidate.email.trim().toLowerCase() : "",
    };
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      console.error("[REGISTER_VALIDATION_ERROR]", parsed.error.flatten());
      const firstIssue = parsed.error.issues[0]?.message || "Invalid input";
      return failJson(
        { error: firstIssue, details: parsed.error.flatten() },
        400
      );
    }

    const { email, role, fullName, phone, neonUserId, rollbackOnFailure } = parsed.data;
    stage = "authenticate_registration_user";
    let normalizedEmail = (email || "").trim().toLowerCase();
    let effectiveUserId = neonUserId || "";
    rollbackContext = {
      rollbackOnFailure: Boolean(rollbackOnFailure),
      userId: effectiveUserId,
      email: normalizedEmail,
    };

    const session = await auth();
    const isVerifiedSocialSession = Boolean(
      session?.user?.id &&
      session.user.id === neonUserId &&
      session.user.emailVerified
    );
    const rawPassword = typeof parsed.data.password === "string" ? parsed.data.password : "";
    let verifiedNewPassword: string | null = null;
    if (!isVerifiedSocialSession || rawPassword.length > 0) {
      const pwResult = passwordSchema.safeParse(rawPassword);
      if (!pwResult.success) {
        return failJson({ error: pwResult.error.issues[0]?.message || "Password does not meet requirements." }, 400);
      }
      verifiedNewPassword = pwResult.data;
    }

    if (session?.user?.id && session.user.id === neonUserId) {
      if (!session.user.email || !email) {
        return NextResponse.json({ error: "A login email is required to finish registration." }, { status: 400 });
      }
      if (session.user.email.trim().toLowerCase() !== normalizedEmail) {
        return NextResponse.json({ error: "The registration email does not match the signed-in account." }, { status: 403 });
      }
      if (
        (session.user.role === "client" || session.user.role === "worker" || session.user.role === "admin") &&
        session.user.role !== role
      ) {
        return NextResponse.json({ error: "The selected role does not match this account." }, { status: 409 });
      }
      normalizedEmail = session.user.email.trim().toLowerCase();
    } else {
      // Unverified registration flow (or stale session from a different account):
      // retry neon_auth.user lookup for pooler read visibility, and verify directly via Neon Auth when recovering.
      if (!neonUserId || !normalizedEmail) {
        return NextResponse.json({ error: "A login account and email are required to finish registration." }, { status: 400 });
      }

      const RECOVERY_SENTINEL_ID = "00000000-0000-4000-8000-000000000000";
      const isRecoveryPlaceholder = neonUserId === RECOVERY_SENTINEL_ID;
      let matchedNeonUser: { id: string; email: string } | null = null;

      if (!isRecoveryPlaceholder) {
        const retryDelaysMs = [0, 250, 600];
        for (const delayMs of retryDelaysMs) {
          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
          const neonAuthUsers = await sql`
            SELECT id, email
            FROM neon_auth.user
            WHERE id = ${neonUserId}
               OR lower(email) = ${normalizedEmail}
            ORDER BY (id = ${neonUserId}) DESC
            LIMIT 1
          `;
          if (neonAuthUsers?.[0]) {
            matchedNeonUser = neonAuthUsers[0] as { id: string; email: string };
            break;
          }
        }
      }

      let verifiedViaAuthApi = false;
      let recoveryInvalidPassword = false;
      const needsCredentialVerification =
        isRecoveryPlaceholder || !matchedNeonUser || matchedNeonUser.id !== neonUserId;

      if (needsCredentialVerification && process.env.NEON_AUTH_BASE_URL) {
        try {
          const origin =
            req.nextUrl.origin ||
            process.env.NEXT_PUBLIC_APP_URL ||
            (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
          const verifyRes = await fetch(`${process.env.NEON_AUTH_BASE_URL}/sign-in/email`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: origin,
            },
            body: JSON.stringify({
              email: normalizedEmail,
              password: parsed.data.password,
            }),
            signal: AbortSignal.timeout(5000),
          });
          const verifyData = await verifyRes.json().catch(() => ({} as any));
          if (verifyRes.ok && verifyData?.user?.id) {
            matchedNeonUser = {
              id: String(verifyData.user.id),
              email: String(verifyData.user.email || normalizedEmail),
            };
            verifiedViaAuthApi = true;
          } else if (
            verifyRes.status === 403 &&
            /verify/i.test(`${verifyData?.code || ""} ${verifyData?.message || ""}`)
          ) {
            verifiedViaAuthApi = true;
            if (!matchedNeonUser) {
              for (const delayMs of [0, 400, 900]) {
                if (delayMs > 0) {
                  await new Promise((resolve) => setTimeout(resolve, delayMs));
                }
                const byEmailRows = await sql`
                  SELECT id, email
                  FROM neon_auth.user
                  WHERE lower(email) = ${normalizedEmail}
                  LIMIT 1
                `;
                if (byEmailRows?.[0]) {
                  matchedNeonUser = byEmailRows[0] as { id: string; email: string };
                  break;
                }
              }
            }
          } else if (verifyRes.status === 401) {
            recoveryInvalidPassword = true;
          }
        } catch (verifyErr) {
          console.warn("[REGISTER_AUTH_API_VERIFY_WARN]", verifyErr instanceof Error ? verifyErr.name : "UnknownError");
        }
      }

      if (recoveryInvalidPassword && (isRecoveryPlaceholder || !matchedNeonUser || matchedNeonUser.id !== neonUserId)) {
        return NextResponse.json(
          { error: "An account with this email already exists. Enter its password to continue registration, or log in." },
          { status: 401 }
        );
      }

      if (matchedNeonUser) {
        if (matchedNeonUser.email.trim().toLowerCase() !== normalizedEmail) {
          return failJson({ error: "The registration email does not match the login account." }, 403);
        }
        if (matchedNeonUser.id !== neonUserId && !verifiedViaAuthApi) {
          return failJson(
            { error: "An account with this email already exists. Please use its password or sign in." },
            409
          );
        }
        effectiveUserId = matchedNeonUser.id;
        normalizedEmail = matchedNeonUser.email.trim().toLowerCase();
        rollbackContext = {
          rollbackOnFailure: Boolean(rollbackOnFailure),
          userId: effectiveUserId,
          email: normalizedEmail,
        };
      } else if (isRecoveryPlaceholder || !verifiedViaAuthApi) {
        return failJson(
          {
            error: verifiedViaAuthApi
              ? "Your login account is still finalizing. Please wait a second and try again."
              : "No matching login account found. Please restart registration.",
          },
          verifiedViaAuthApi ? 409 : 404
        );
      }
    }

    const phoneDigits = phone.replace(/\D/g, "");
    const normalizedPhone = phoneDigits.length === 10 && phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;
    if (!/^\d{9}$/.test(normalizedPhone)) {
      return failJson({ error: "Enter a valid 9-digit phone number without the +251 country code." }, 400);
    }

    stage = "validate_registration_uploads";
    const sessionAvatarUrl =
      isVerifiedSocialSession && typeof (session?.user as any)?.image === "string"
        ? String((session?.user as any).image).trim()
        : "";
    let profilePhotoDataUrl: string | null = null;
    const certificateDataUrls: Array<{ name: string; mimeType: string; dataUrl: string; size: number }> = [];
    if (role === "worker") {
      const faydaDocUrl = parsed.data.faydaDocUrl;
      if (!faydaDocUrl) {
        return failJson({ error: "A Fayda ID document is required for worker registration." }, 400);
      }
      if (!isTrustedUploadReference(faydaDocUrl, { allowDataImage: true })) {
        return failJson({ error: "Invalid Fayda document reference" }, 400);
      }
      if (faydaDocUrl.startsWith("data:")) {
        const docValidation = validateClientIdentityDocument(faydaDocUrl);
        if (!docValidation.ok) {
          return failJson({ error: docValidation.error }, 400);
        }
      }
      if (!validateFin(parsed.data.faydaFinNumber)) {
        return failJson({ error: "Worker registration requires a 12-digit Fayda FIN." }, 400);
      }
      if (profilePhoto && profilePhoto.size > 0) {
        if (profilePhoto.size > MAX_PROFILE_PHOTO_SIZE) {
          return failJson({ error: "A valid profile photo under 250 KB is required." }, 400);
        }
        const detectedPhotoType = detectFileType(Buffer.from(await profilePhoto.arrayBuffer()));
        if (!detectedPhotoType || !PROFILE_PHOTO_MIME_TYPES.has(detectedPhotoType)) {
          return failJson({ error: "Profile photo must be a valid JPG, PNG, or WEBP image." }, 400);
        }
        profilePhotoDataUrl = `data:${detectedPhotoType};base64,${Buffer.from(await profilePhoto.arrayBuffer()).toString("base64")}`;
      } else if (
        isVerifiedSocialSession &&
        parsed.data.avatarDataUrl &&
        /^https:\/\//i.test(parsed.data.avatarDataUrl) &&
        parsed.data.avatarDataUrl === sessionAvatarUrl
      ) {
        profilePhotoDataUrl = sessionAvatarUrl;
      } else {
        return failJson({ error: "A valid profile photo under 250 KB is required." }, 400);
      }
      if (certificateFiles.length > MAX_CERTIFICATES) {
        return failJson({ error: "Upload up to 5 learning certificates." }, 400);
      }
      let certificatesSize = 0;
      for (const file of certificateFiles) {
        if (file.size === 0 || file.size > MAX_CERTIFICATE_SIZE) {
          return failJson({ error: "Each certificate must be a PDF, JPG, PNG, or WEBP file no larger than 1 MB." }, 400);
        }
        const detectedCertType = detectFileType(Buffer.from(await file.arrayBuffer()));
        if (!detectedCertType || !CERTIFICATE_MIME_TYPES.has(detectedCertType)) {
          return failJson({ error: "Each certificate must be a valid PDF, JPG, PNG, or WEBP file." }, 400);
        }
        certificatesSize += file.size;
        certificateDataUrls.push({
          name: file.name.replace(/[\\/\0-\x1f]/g, "_").slice(0, 180) || "certificate",
          mimeType: detectedCertType,
          dataUrl: `data:${detectedCertType};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`,
          size: file.size,
        });
      }
      if (certificatesSize > MAX_CERTIFICATES_TOTAL) {
        return failJson({ error: "All certificates together must be no larger than 2 MB." }, 400);
      }
    }

    const sanitizedFullName = sanitizeText(fullName);
    let protectedClientFin: ReturnType<typeof protectFin> | null = null;
    let protectedWorkerFin: ReturnType<typeof protectFin> | null = null;
    let protectedWorkerDocument: string | null = null;
    let submittedClientDocument: string | null = null;
    stage = "prepare_client_verification";
    const clientColumns = role === "client" ? await getClientIdentityColumns() : null;

    if (role === "client") {
      const avatarDataUrl = parsed.data.avatarDataUrl || "";
      const isGoogleAvatar = Boolean(
        isVerifiedSocialSession &&
        /^https:\/\//i.test(avatarDataUrl) &&
        avatarDataUrl === sessionAvatarUrl
      );
      const avatarMatch = avatarDataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/);
      if (!isGoogleAvatar && (!avatarMatch || avatarMatch[2].length > 341_336)) {
        return failJson({ error: "A JPG, PNG, or WEBP profile photo under 250 KB is required." }, 400);
      }
      const { faydaFinNumber, faydaDocDataUrl } = parsed.data;
      const hasFin = typeof faydaFinNumber === "string" && faydaFinNumber.trim().length > 0;
      const hasDoc = typeof faydaDocDataUrl === "string" && faydaDocDataUrl.trim().length > 0;

      if (hasFin !== hasDoc) {
        return failJson(
          { error: "Submit both your 12-digit FIN and Fayda ID image together, or skip verification for now." },
          400
        );
      }

      if (hasFin && hasDoc) {
        const normalizedFin = validateFin(faydaFinNumber);
        if (!normalizedFin) {
          return failJson({ error: "FIN must be exactly 12 digits." }, 400);
        }

        const docValidation = validateClientIdentityDocument(faydaDocDataUrl);
        if (!docValidation.ok) {
          return failJson({ error: docValidation.error }, 400);
        }

        protectedClientFin = protectFin(normalizedFin, effectiveUserId, "profile");
        submittedClientDocument = protectFaydaDocument(faydaDocDataUrl, effectiveUserId, "client");
      }
    }

    if (role === "worker") {
      stage = "protect_worker_fin";
      const normalizedFin = validateFin(parsed.data.faydaFinNumber);
      if (!normalizedFin) {
        return failJson({ error: "Worker registration requires a 12-digit Fayda FIN." }, 400);
      }
      protectedWorkerFin = protectFin(normalizedFin, effectiveUserId, "profile");
      protectedWorkerDocument = protectFaydaDocument(parsed.data.faydaDocUrl || "", effectiveUserId, "worker");
    }

    // Neon Auth creates the identity first. Reuse its matching local row so a
    // retry can finish profile creation after a transient database/API failure.
    stage = "find_existing_user";
    const existingUsers = await sql`
      SELECT id, role
      FROM users
      WHERE id = ${effectiveUserId}
         OR lower(email) = ${normalizedEmail}
      ORDER BY (id = ${effectiveUserId}) DESC
      LIMIT 1
    `;
    let userId: string = effectiveUserId;
    const shouldCreateUserRow = !existingUsers[0];
    if (existingUsers[0]) {
      if (existingUsers[0].id !== effectiveUserId || existingUsers[0].role !== role) {
        return failJson({ error: "An account already exists with this email or phone number." }, 409);
      }
      userId = existingUsers[0].id;
    } else {
      const existingPhoneRows = await sql`
        SELECT id
        FROM users
        WHERE phone = ${normalizedPhone}
           OR phone = ${`0${normalizedPhone}`}
        LIMIT 1
      `;
      if (existingPhoneRows.length > 0) {
        return failJson({ error: "An account already exists with this phone number." }, 409);
      }
    }

    const storedPasswordHashMarker =
      isVerifiedSocialSession && !verifiedNewPassword
        ? "managed_by_neon_auth_google"
        : "managed_by_neon_auth";

    let optionalCredentialInsertQueries: any[] = [];
    if (isVerifiedSocialSession && verifiedNewPassword) {
      const existingCred = await sql`
        SELECT id FROM neon_auth.account
        WHERE "userId" = ${userId} AND "providerId" = 'credential'
        LIMIT 1
      `;
      if (existingCred.length === 0) {
        const hashedPassword = hashCredentialPassword(verifiedNewPassword);
        optionalCredentialInsertQueries = [
          sql`
            INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
            VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${hashedPassword}, NOW(), NOW())
          `,
        ];
      }
    }

    // Atomic all-or-nothing persistence across users + profile + certificates
    if (role === "worker") {
      stage = "save_worker_profile";
      const { dateOfBirth, gender, district, skills, faydaDocUrl, bio } = parsed.data;
      const sanitizedBio = bio ? sanitizeText(bio) : null;
      const sanitizedDistrict = district ? sanitizeText(district) : null;

      if (!profilePhotoDataUrl) {
        return failJson({ error: "Worker profile photo is required." }, 400);
      }
      const existingProfile = await sql`
        SELECT user_id, verification_status, is_verified, fin_fingerprint, fayda_doc_url
        FROM worker_profiles
        WHERE user_id = ${userId}
        LIMIT 1
      `;
      const existingIdentity = existingProfile[0];
      let existingDocumentMatches = false;
      if (existingIdentity?.fayda_doc_url) {
        try {
          existingDocumentMatches = revealFaydaDocument(existingIdentity.fayda_doc_url, userId, "worker") === faydaDocUrl;
        } catch {
          existingDocumentMatches = false;
        }
      }
      const sameSubmittedIdentity = Boolean(
        existingIdentity &&
        existingIdentity.fin_fingerprint === protectedWorkerFin?.finFingerprint &&
        existingDocumentMatches
      );
      const finCanBeAddedToExistingPendingDocument = Boolean(
        existingIdentity &&
        !existingIdentity.fin_fingerprint &&
        existingDocumentMatches
      );
      if (
        existingIdentity &&
        (existingIdentity.verification_status === "approved" || existingIdentity.is_verified) &&
        !sameSubmittedIdentity
      ) {
        return failJson(
          { error: "This worker identity is already verified. Contact support if your Fayda details need to be corrected." },
          409,
        );
      }
      if (
        existingIdentity &&
        (existingIdentity.verification_status === "approved" || existingIdentity.is_verified) &&
        sameSubmittedIdentity
      ) {
        return NextResponse.json({ message: "Registration successful", userId }, { status: 200 });
      }
      if (existingIdentity && (existingIdentity.fin_fingerprint || existingIdentity.fayda_doc_url)) {
        if (!sameSubmittedIdentity && !finCanBeAddedToExistingPendingDocument) {
          return failJson(
            { error: "Fayda details for this worker account are already on file. Use the verification resubmission flow to update them." },
            409,
          );
        }
        if (existingIdentity.verification_status !== "pending") {
          return failJson(
            { error: "This Fayda review is no longer pending. Use the verification resubmission flow or contact support." },
            409,
          );
        }
      }

      const workerTxQueries = [
        ...(shouldCreateUserRow
          ? [
              sql`
                INSERT INTO users (id, email, password_hash, role, phone)
                VALUES (${effectiveUserId}, ${normalizedEmail}, ${storedPasswordHashMarker}, ${role}, ${normalizedPhone})
              `,
            ]
          : []),
        ...optionalCredentialInsertQueries,
        existingIdentity
          ? sql`
              UPDATE worker_profiles
              SET full_name = ${sanitizedFullName}, date_of_birth = ${dateOfBirth ? new Date(dateOfBirth) : null},
                  gender = ${gender ?? null}, district = ${sanitizedDistrict}, skills = ${skills ?? null},
                  fayda_doc_url = ${protectedWorkerDocument}, bio = ${sanitizedBio},
                  fin_encrypted = ${protectedWorkerFin?.finEncrypted ?? null},
                  fin_encryption_key_id = ${protectedWorkerFin?.finEncryptionKeyId ?? null},
                  fin_fingerprint = ${protectedWorkerFin?.finFingerprint ?? null},
                  fin_last4 = ${protectedWorkerFin?.finLast4 ?? null},
                  verification_status = 'pending', is_verified = false
              WHERE user_id = ${userId}
            `
          : sql`
              INSERT INTO worker_profiles (
                user_id, full_name, date_of_birth, gender, district, skills,
                fayda_doc_url, fin_encrypted, fin_encryption_key_id, fin_fingerprint, fin_last4,
                avatar_url, bio, is_verified, verification_status)
              VALUES (
                ${userId}, ${sanitizedFullName}, ${dateOfBirth ? new Date(dateOfBirth) : null},
                ${gender ?? null}, ${sanitizedDistrict}, ${skills ?? null}, ${protectedWorkerDocument},
                ${protectedWorkerFin?.finEncrypted ?? null}, ${protectedWorkerFin?.finEncryptionKeyId ?? null},
                ${protectedWorkerFin?.finFingerprint ?? null}, ${protectedWorkerFin?.finLast4 ?? null},
                ${profilePhotoDataUrl}, ${sanitizedBio}, false, 'pending'
              )
            `,
        sql`DELETE FROM worker_training_certificates WHERE worker_user_id = ${userId}`,
        ...certificateDataUrls.map((certificate) =>
          sql`
            INSERT INTO worker_training_certificates (worker_user_id, file_name, mime_type, file_size, document_data_url)
            VALUES (${userId}, ${certificate.name}, ${certificate.mimeType}, ${certificate.size}, ${certificate.dataUrl})
          `
        ),
      ];
      await sql.transaction(workerTxQueries);
      if (shouldCreateUserRow) {
        await markUserOnboardingPending(userId);
      }

      if (faydaDocUrl) {
        const neonVerifiedRows = await sql`
          SELECT "emailVerified" FROM neon_auth.user WHERE id = ${userId} LIMIT 1
        `;
        if (neonVerifiedRows[0]?.emailVerified) {
          stage = "record_worker_verification_submission";
          await recordVerificationSubmission("worker", userId, protectedWorkerDocument, protectedWorkerFin?.finLast4 ?? null);
        }
      }
    } else {
      stage = "find_existing_client_profile";
      const existingProfile = await sql`SELECT user_id FROM client_profiles WHERE user_id = ${userId} LIMIT 1`;
      stage = "save_client_profile";
      if (existingProfile[0]) {
        const clientUpdateTx = [
          ...(shouldCreateUserRow
            ? [
                sql`
                  INSERT INTO users (id, email, password_hash, role, phone)
                  VALUES (${effectiveUserId}, ${normalizedEmail}, 'managed_by_neon_auth', ${role}, ${normalizedPhone})
                `,
              ]
            : []),
          ...(protectedClientFin && submittedClientDocument
            ? [
                sql`
                  UPDATE client_profiles
                  SET fayda_doc_url = ${submittedClientDocument},
                      fin_encrypted = ${protectedClientFin.finEncrypted},
                      fin_encryption_key_id = ${protectedClientFin.finEncryptionKeyId},
                      fin_fingerprint = ${protectedClientFin.finFingerprint},
                      fin_last4 = ${protectedClientFin.finLast4},
                      verification_status = 'pending',
                      is_verified = false
                  WHERE user_id = ${userId}
                `,
              ]
            : []),
          sql`
            UPDATE client_profiles
            SET avatar_url = COALESCE(avatar_url, ${parsed.data.avatarDataUrl})
            WHERE user_id = ${userId}
          `,
        ];
        await sql.transaction(clientUpdateTx);
        const neonVerifiedRows = await sql`
          SELECT "emailVerified" FROM neon_auth.user WHERE id = ${userId} LIMIT 1
        `;
        if (protectedClientFin && submittedClientDocument && neonVerifiedRows[0]?.emailVerified) {
          await recordVerificationSubmission("client", userId, submittedClientDocument, protectedClientFin.finLast4).catch((error) => {
            console.error("[REGISTER_VERIFICATION_SUBMISSION_ERROR]", error);
          });
        }
        return NextResponse.json({ message: "Registration successful", userId }, { status: 200 });
      }

      const clientInsertQuery = protectedClientFin
        ? clientColumns?.has("verification_status")
          ? sql`
              INSERT INTO client_profiles (
                user_id,
                full_name,
                avatar_url,
                fayda_doc_url,
                fin_encrypted,
                fin_encryption_key_id,
                fin_fingerprint,
                fin_last4,
                verification_status,
                is_verified
              )
              VALUES (
                ${userId},
                ${sanitizedFullName},
                ${parsed.data.avatarDataUrl},
                ${submittedClientDocument},
                ${protectedClientFin.finEncrypted},
                ${protectedClientFin.finEncryptionKeyId},
                ${protectedClientFin.finFingerprint},
                ${protectedClientFin.finLast4},
                'pending',
                false
              )
            `
          : sql`
              INSERT INTO client_profiles (
                user_id,
                full_name,
                avatar_url,
                fayda_doc_url,
                fin_encrypted,
                fin_encryption_key_id,
                fin_fingerprint,
                fin_last4,
                is_verified
              )
              VALUES (
                ${userId},
                ${sanitizedFullName},
                ${parsed.data.avatarDataUrl},
                ${submittedClientDocument},
                ${protectedClientFin.finEncrypted},
                ${protectedClientFin.finEncryptionKeyId},
                ${protectedClientFin.finFingerprint},
                ${protectedClientFin.finLast4},
                false
              )
            `
        : sql`
            INSERT INTO client_profiles (user_id, full_name, avatar_url, verification_status, is_verified)
            VALUES (${userId}, ${sanitizedFullName}, ${parsed.data.avatarDataUrl}, 'not_started', false)
          `;

      await sql.transaction([
        ...(shouldCreateUserRow
          ? [
              sql`
                INSERT INTO users (id, email, password_hash, role, phone)
                VALUES (${effectiveUserId}, ${normalizedEmail}, ${storedPasswordHashMarker}, ${role}, ${normalizedPhone})
              `,
            ]
          : []),
        ...optionalCredentialInsertQueries,
        clientInsertQuery,
      ]);
      if (shouldCreateUserRow) {
        await markUserOnboardingPending(userId);
      }

      const neonVerifiedRows = await sql`
        SELECT "emailVerified" FROM neon_auth.user WHERE id = ${userId} LIMIT 1
      `;
      const isEmailVerifiedNow = Boolean(neonVerifiedRows[0]?.emailVerified);

      if (protectedClientFin && isEmailVerifiedNow) {
        stage = "record_client_verification_submission";
        await recordVerificationSubmission("client", userId, submittedClientDocument, protectedClientFin.finLast4).catch((error) => {
          console.error("[REGISTER_VERIFICATION_SUBMISSION_ERROR]", getSafeRegistrationError(error, "record_client_verification_submission"));
        });
        stage = "write_client_verification_audit";
        await sql`
          INSERT INTO audit_logs (user_id, action, details)
          VALUES (
            ${userId},
            'client_verification_submitted',
            ${JSON.stringify({
              userId,
              status: "pending",
              source: "registration",
              timestamp: new Date().toISOString(),
            })}
          )
        `.catch((error: unknown) => console.error("[REGISTER_AUDIT_LOG_ERROR]", getSafeRegistrationError(error, "write_client_verification_audit")));
      }
      if (isEmailVerifiedNow) {
        stage = "create_client_notification";
        await createNotification({
          userId,
          type: "identity_verification_required",
          title: "Complete Fayda Verification",
          body: "Complete Fayda identity verification before creating or signing legally binding contracts.",
          linkHref: "/client/profile/settings?verify=1",
        });
      }
    }

    return NextResponse.json(
      { message: "Registration successful", userId },
      { status: 201 }
    );
  } catch (error: any) {
    const incidentId = randomUUID();
    console.error("[REGISTER_ERROR]", incidentId, getSafeRegistrationError(error, stage));
    await maybeRollbackFreshNeonAuth();
    
    // Handle unique constraint violations
    if (error?.code === "23505" && error?.constraint === "worker_fin_fingerprint_unique_idx") {
      return NextResponse.json(
        { error: "This Fayda FIN is already associated with another worker account. Check the number or contact support." },
        { status: 409 }
      );
    }

    if (error?.code === "23505") {
      return NextResponse.json(
        { error: "Account already exists with this email or phone number." },
        { status: 409 }
      );
    }

    return NextResponse.json({
      error: `Registration could not be completed. No partial account was kept; please review your details and try again. Reference: ${incidentId}`,
    }, { status: 500 });
  }
}
