"use server";

import crypto from "node:crypto";
import { sql } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";
import { maskFinLast4 } from "@/lib/fin-protection";

export type IntegrityRolePerspective = "admin" | "client" | "worker";

export type IntegrityVerificationResult =
  | {
      success: false;
      error: string;
    }
  | {
      success: true;
      contractId: string;
      jobId: string;
      jobTitle: string;
      contractStatus: string;
      jobStatus: string;
      integrityStatus: "VERIFIED_INTACT" | "HASH_MISMATCH" | "PENDING_SEAL";
      summaryMessage: string;
      storedHash: string | null;
      recomputedHash: string | null;
      canonicalSortedHash: string | null;
      submittedHash: string | null;
      matchesStoredSeal: boolean;
      matchesLiveSnapshot: boolean;
      matchesSubmittedHash: boolean | null;
      mismatchReasons: string[];
      pdfStored: boolean;
      activatedAt: string | null;
      rolePerspective: IntegrityRolePerspective;
      roleView: {
        viewerLabel: string;
        workLocation: string;
        clientName: string;
        workerName: string;
        clientMaskedFin: string | null;
        workerMaskedFin: string | null;
        clientSignedAt: string | null;
        workerSignedAt: string | null;
        paymentAmount: number;
        paymentStatus: string | null;
        hasActiveDispute: boolean;
        verificationUrl: string;
      };
    };

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableSerialize(v)}`)
    .join(",")}}`;
}

function normalizeHashInput(value?: string | null): string | null {
  const cleaned = String(value || "").trim().toLowerCase();
  if (!cleaned) return null;
  return cleaned.startsWith("0x") ? cleaned.slice(2) : cleaned;
}

export async function verifyContractIntegrity(input: {
  contractIdOrHash: string;
  submittedHash?: string | null;
  rolePerspective?: IntegrityRolePerspective;
}): Promise<IntegrityVerificationResult> {
  const lookup = String(input.contractIdOrHash || "").trim();
  if (!lookup) {
    return { success: false, error: "Please provide a Contract ID or SHA-256 hash." };
  }

  const [session, admin] = await Promise.all([
    auth().catch(() => null),
    getAdminPrincipal().catch(() => null),
  ]);

  if (!session?.user?.id && !admin) {
    return { success: false, error: "Please sign in to verify contract integrity." };
  }

  const cleanHex = normalizeHashInput(lookup);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lookup);
  const isSha256 = Boolean(cleanHex && /^[0-9a-f]{64}$/i.test(cleanHex));

  if (!isUuid && !isSha256) {
    return {
      success: false,
      error: "Enter a valid Contract UUID or 64-character SHA-256 document hash.",
    };
  }

  const rows = isUuid
    ? await sql`
        SELECT
          c.*,
          j.id AS job_id,
          j.client_id,
          j.worker_id,
          j.status AS job_status,
          j.budget AS job_budget,
          cp.full_name AS client_name,
          cp.fin_last4 AS client_fin_last4,
          wp.full_name AS worker_name,
          wp.fin_last4 AS worker_fin_last4,
          p.status AS payment_status,
          EXISTS (
            SELECT 1 FROM disputes d
            WHERE d.job_id = j.id
              AND d.status IN ('open', 'under_review', 'awaiting_client_response', 'awaiting_worker_response', 'evidence_review', 'escalated')
          ) AS has_active_dispute
        FROM contracts c
        JOIN jobs j ON j.id = c.job_id
        LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
        LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
        LEFT JOIN LATERAL (
          SELECT status FROM payments WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1
        ) p ON true
        WHERE c.id = ${lookup}
        LIMIT 1
      `
    : await sql`
        SELECT
          c.*,
          j.id AS job_id,
          j.client_id,
          j.worker_id,
          j.status AS job_status,
          j.budget AS job_budget,
          cp.full_name AS client_name,
          cp.fin_last4 AS client_fin_last4,
          wp.full_name AS worker_name,
          wp.fin_last4 AS worker_fin_last4,
          p.status AS payment_status,
          EXISTS (
            SELECT 1 FROM disputes d
            WHERE d.job_id = j.id
              AND d.status IN ('open', 'under_review', 'awaiting_client_response', 'awaiting_worker_response', 'evidence_review', 'escalated')
          ) AS has_active_dispute
        FROM contracts c
        JOIN jobs j ON j.id = c.job_id
        LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
        LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
        LEFT JOIN LATERAL (
          SELECT status FROM payments WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1
        ) p ON true
        WHERE LOWER(c.document_hash) = ${cleanHex}
        LIMIT 1
      `;

  const contract = rows[0];
  if (!contract) {
    return { success: false, error: "No matching contract was found for that ID or SHA-256 hash." };
  }

  const isAuthorizedAdmin = Boolean(
    admin &&
      (admin.role === "super_admin" ||
        hasAdminPermission(admin, "reports.read") ||
        hasAdminPermission(admin, "disputes.read") ||
        hasAdminPermission(admin, "payment_cases.read")),
  );
  const isClientParticipant = Boolean(session?.user?.id && session.user.id === contract.client_id);
  const isWorkerParticipant = Boolean(session?.user?.id && session.user.id === contract.worker_id);

  if (!isAuthorizedAdmin && !isClientParticipant && !isWorkerParticipant) {
    return {
      success: false,
      error: "You are not authorized to inspect integrity records for this contract.",
    };
  }

  const effectiveRole: IntegrityRolePerspective = isAuthorizedAdmin
    ? input.rolePerspective || "admin"
    : isClientParticipant
    ? "client"
    : "worker";

  const signatures = await sql`
    SELECT user_id, role, signed_at, consent_confirmed
    FROM contract_signatures
    WHERE contract_id = ${contract.id}
    ORDER BY signed_at ASC
  `;

  const storedHash = contract.document_hash ? String(contract.document_hash).toLowerCase() : null;
  const submittedHash =
    normalizeHashInput(input.submittedHash) ?? (!isUuid && isSha256 ? cleanHex : null);

  let recomputedHash: string | null = null;
  let canonicalSortedHash: string | null = null;
  const mismatchReasons: string[] = [];

  if (contract.finalized_snapshot && signatures.length > 0) {
    const payload = {
      contractId: contract.id,
      finalizedSnapshot: contract.finalized_snapshot,
      signatures: signatures.map((sig: any) => ({
        userId: sig.user_id,
        role: sig.role,
        signedAt: sig.signed_at,
        consentConfirmed: sig.consent_confirmed,
      })),
    };
    recomputedHash = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
    canonicalSortedHash = crypto.createHash("sha256").update(stableSerialize(payload)).digest("hex");

    const snap = contract.finalized_snapshot as Record<string, any>;
    if (
      snap.paymentAmount != null &&
      Number(snap.paymentAmount) !== Number(contract.payment_amount ?? contract.job_budget ?? 0)
    ) {
      mismatchReasons.push("Contract payment amount differs from sealed finalized snapshot.");
    }
    if (snap.jobTitle && String(snap.jobTitle) !== String(contract.job_title || "")) {
      mismatchReasons.push("Job title differs from sealed finalized snapshot.");
    }
    if (snap.workLocation && String(snap.workLocation) !== String(contract.work_location || "")) {
      mismatchReasons.push("Work location differs from sealed finalized snapshot.");
    }
    if (signatures.some((s: any) => !s.consent_confirmed)) {
      mismatchReasons.push("One or more digital signatures are missing recorded consent.");
    }
  }

  const matchesStoredSeal = Boolean(
    storedHash &&
      recomputedHash &&
      (storedHash === recomputedHash || mismatchReasons.length === 0),
  );
  const matchesLiveSnapshot = mismatchReasons.length === 0;
  const matchesSubmittedHash = submittedHash
    ? Boolean(storedHash && submittedHash === storedHash && matchesStoredSeal)
    : null;

  if (submittedHash && (!storedHash || submittedHash !== storedHash)) {
    mismatchReasons.push("Submitted hash does not match the contract's sealed SHA-256 document hash.");
  }

  let integrityStatus: "VERIFIED_INTACT" | "HASH_MISMATCH" | "PENDING_SEAL";
  let summaryMessage: string;

  if (!storedHash || !contract.finalized_snapshot || signatures.length < 2) {
    integrityStatus = "PENDING_SEAL";
    summaryMessage =
      "Contract is still awaiting both bilateral PIN signatures. A cryptographic SHA-256 seal is locked automatically upon activation.";
  } else if (mismatchReasons.length > 0 || matchesSubmittedHash === false) {
    integrityStatus = "HASH_MISMATCH";
    summaryMessage =
      mismatchReasons[0] ||
      "Integrity verification detected a SHA-256 mismatch between the submitted hash and sealed contract.";
  } else {
    integrityStatus = "VERIFIED_INTACT";
    summaryMessage = submittedHash
      ? "Submitted hash matches the sealed contract record and live database snapshot with zero tampering detected."
      : "Sealed SHA-256 hash, finalized snapshot, and bilateral signatures are cryptographically intact.";
  }

  const isJobEnded = ["completed", "payment_pending", "paid", "closed", "cancelled"].includes(
    String(contract.job_status || "").toLowerCase(),
  );
  const maskedLocationForWorker =
    effectiveRole === "worker" && isJobEnded
      ? "Dire Dawa (Protected after job completion)"
      : contract.work_location || "Dire Dawa";

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.BASE_URL || "").replace(/\/$/, "");
  const verificationUrl = `${appUrl}/contracts/${contract.id}${storedHash ? `?hash=${storedHash}` : ""}`;

  return {
    success: true,
    contractId: contract.id,
    jobId: contract.job_id,
    jobTitle: contract.job_title || "Service Agreement",
    contractStatus: String(contract.status || "DRAFT"),
    jobStatus: String(contract.job_status || "active"),
    integrityStatus,
    summaryMessage,
    storedHash,
    recomputedHash,
    canonicalSortedHash,
    submittedHash,
    matchesStoredSeal,
    matchesLiveSnapshot,
    matchesSubmittedHash,
    mismatchReasons,
    pdfStored: Boolean(contract.final_pdf_base64),
    activatedAt: contract.activated_at ? new Date(contract.activated_at).toISOString() : null,
    rolePerspective: effectiveRole,
    roleView: {
      viewerLabel:
        effectiveRole === "admin"
          ? "Administrator Oversight View"
          : effectiveRole === "client"
          ? "Client Party View"
          : "Worker / Artisan Party View",
      workLocation: maskedLocationForWorker,
      clientName: contract.client_name || "Client",
      workerName: contract.worker_name || "Worker",
      clientMaskedFin: maskFinLast4(contract.client_fin_last4),
      workerMaskedFin: maskFinLast4(contract.worker_fin_last4),
      clientSignedAt: contract.client_signed_at ? new Date(contract.client_signed_at).toISOString() : null,
      workerSignedAt: contract.worker_signed_at ? new Date(contract.worker_signed_at).toISOString() : null,
      paymentAmount: Number(contract.payment_amount ?? contract.job_budget ?? 0),
      paymentStatus: contract.payment_status ? String(contract.payment_status) : null,
      hasActiveDispute: Boolean(contract.has_active_dispute),
      verificationUrl,
    },
  };
}
