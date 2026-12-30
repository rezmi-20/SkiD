import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isActiveVerifiedWorker } from "@/lib/identity-lifecycle";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";
import { isChapaTestMode } from "@/lib/config";
import { verifyChapaPayment } from "@/lib/chapa";

export const dynamic = "force-dynamic";

function cleanChapaReference(value: unknown): string | null {
  const ref = typeof value === "string" ? value.trim() : "";
  if (!ref || ref.startsWith("DIRESKILL-") || ref.startsWith("DS-")) {
    return null;
  }
  return ref;
}

const ALLOWED_CHAPA_RECEIPT_HOSTS = new Set(["checkout.chapa.co", "chapa.link", "receipt.chapa.co"]);

function extractDirectReceiptUrl(payload: any): string | null {
  const candidates = [
    payload?.data?.receipt_url,
    payload?.data?.receiptUrl,
    payload?.receipt_url,
    payload?.receiptUrl,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" && ALLOWED_CHAPA_RECEIPT_HOSTS.has(parsed.hostname)) {
        return parsed.toString();
      }
    } catch {
      // Ignore malformed candidate URLs.
    }
  }
  return null;
}

function buildOfficialReceiptCandidates(reference: string | null, directReceiptUrl: string | null): string[] {
  const candidates: string[] = [];
  if (directReceiptUrl) candidates.push(directReceiptUrl);

  if (reference) {
    const encoded = encodeURIComponent(reference);
    const testUrl = `https://checkout.chapa.co/checkout/test-payment-receipt/${encoded}`;
    const liveUrl = `https://chapa.link/payment-receipt/${encoded}`;
    if (isChapaTestMode()) {
      candidates.push(testUrl, liveUrl);
    } else {
      candidates.push(liveUrl, testUrl);
    }
  }

  return Array.from(new Set(candidates));
}

async function resolveReachableChapaUrl(candidates: string[]): Promise<string | null> {
  for (const url of candidates) {
    try {
      let res = await fetch(url, {
        method: "HEAD",
        redirect: "follow",
        cache: "no-store",
      });
      if (res.status === 405) {
        res = await fetch(url, {
          method: "GET",
          redirect: "follow",
          cache: "no-store",
        });
      }
      if (res.ok) {
        return url;
      }
    } catch {
      // Try next official Chapa receipt endpoint candidate.
    }
  }
  return null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  try {
    const session = await auth();
    const admin = await getAdminPrincipal().catch(() => null);
    if (!session?.user?.id && !admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { paymentId } = await params;
    const rows = await sql`
      SELECT
        p.id as payment_id,
        p.status,
        p.chapa_status,
        p.chapa_ref,
        p.chapa_reference,
        p.chapa_response,
        j.client_id,
        j.worker_id
      FROM payments p
      JOIN jobs j ON p.job_id = j.id
      WHERE p.id = ${paymentId}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
    }

    const payment = rows[0];
    const isWorkerParticipant = Boolean(session?.user?.id && session.user.id === payment.worker_id);
    const canRead =
      (hasAdminPermission(admin, "payment_cases.read") || hasAdminPermission(admin, "reports.read")) ||
      Boolean(session?.user?.id && session.user.id === payment.client_id) ||
      (isWorkerParticipant && Boolean(session?.user?.id) && await isActiveVerifiedWorker(session!.user.id));

    if (!canRead) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (payment.status !== "released") {
      return NextResponse.json(
        { error: "Official receipt is available only after verified payment release." },
        { status: 409 },
      );
    }

    if (String(payment.chapa_status || "").toLowerCase() === "manual_verified") {
      const verifRows = await sql`
        SELECT id
        FROM payment_verification_requests
        WHERE payment_id = ${payment.payment_id}
          AND status = 'approved'
        ORDER BY created_at DESC
        LIMIT 1
      `;
      const verifId = verifRows[0]?.id;
      if (verifId) {
        const localReceiptPath = `/api/payments/verifications/${verifId}/receipt`;
        if (req.nextUrl.searchParams.get("format") === "json") {
          return NextResponse.json({
            success: true,
            provider: "manual_verified",
            txRef: payment.chapa_ref,
            reference: payment.chapa_reference || payment.chapa_ref,
            receiptUrl: localReceiptPath,
            reachableOnChapa: false,
          });
        }
        return NextResponse.redirect(new URL(localReceiptPath, req.url), 307);
      }
    }

    if (String(payment.chapa_status || "").toLowerCase() !== "success") {
      return NextResponse.json(
        { error: "Official Chapa receipt is available only after verified Chapa settlement." },
        { status: 409 },
      );
    }

    let storedResponse: any = null;
    if (payment.chapa_response && typeof payment.chapa_response === "object") {
      storedResponse = payment.chapa_response;
    } else if (typeof payment.chapa_response === "string") {
      try {
        storedResponse = JSON.parse(payment.chapa_response);
      } catch {
        storedResponse = null;
      }
    }

    let chapaReference =
      cleanChapaReference(payment.chapa_reference) ||
      cleanChapaReference(storedResponse?.data?.reference) ||
      cleanChapaReference(storedResponse?.reference);
    let directReceiptUrl = extractDirectReceiptUrl(storedResponse);

    // Always verify against Chapa if the Chapa internal reference isn't captured yet.
    if ((!chapaReference || !directReceiptUrl) && payment.chapa_ref) {
      try {
        const verified = await verifyChapaPayment(payment.chapa_ref);
        const verifiedData = (verified as any)?.data ?? {};
        const fetchedRef = cleanChapaReference(verifiedData?.reference);
        const fetchedReceiptUrl = extractDirectReceiptUrl(verified);

        if (fetchedRef) chapaReference = fetchedRef;
        if (fetchedReceiptUrl) directReceiptUrl = fetchedReceiptUrl;

        if (fetchedRef && fetchedRef !== payment.chapa_reference) {
          await sql`
            UPDATE payments
            SET chapa_reference = ${fetchedRef},
                chapa_response = COALESCE(chapa_response, ${JSON.stringify(verified)}::jsonb),
                updated_at = NOW()
            WHERE id = ${payment.payment_id}
          `.catch(async () => {
            await sql`
              UPDATE payments
              SET chapa_reference = ${fetchedRef},
                  updated_at = NOW()
              WHERE id = ${payment.payment_id}
            `;
          });
        }
      } catch (verifyErr) {
        console.warn("[RECEIPT_CHAPA_VERIFY_WARN]", verifyErr instanceof Error ? verifyErr.message : "VerifyFailed");
      }
    }

    const candidates = buildOfficialReceiptCandidates(chapaReference, directReceiptUrl);
    const resolvedUrl = await resolveReachableChapaUrl(candidates);
    const chapaReceiptUrl = resolvedUrl || candidates[0] || null;

    if (req.nextUrl.searchParams.get("format") === "json") {
      if (!chapaReceiptUrl) {
        return NextResponse.json(
          {
            success: false,
            error: "Chapa did not return an official receipt reference for this transaction.",
            txRef: payment.chapa_ref,
          },
          { status: 404 },
        );
      }
      return NextResponse.json({
        success: true,
        provider: "chapa",
        txRef: payment.chapa_ref,
        reference: chapaReference,
        receiptUrl: chapaReceiptUrl,
        reachableOnChapa: Boolean(resolvedUrl),
      });
    }

    if (!chapaReceiptUrl || !resolvedUrl) {
      return NextResponse.json(
        {
          error:
            "Chapa's official hosted receipt is currently unavailable for this transaction reference. Note: older sandbox test receipts expire on Chapa servers.",
          txRef: payment.chapa_ref,
          chapaReference,
        },
        { status: 404 },
      );
    }

    return NextResponse.redirect(resolvedUrl, 307);
  } catch (error) {
    console.error("[RECEIPT_API_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json(
      { error: "Failed to fetch official Chapa receipt." },
      { status: 500 },
    );
  }
}
