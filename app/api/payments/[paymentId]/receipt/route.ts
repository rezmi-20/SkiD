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
        p.amount,
        p.commission_amount,
        p.net_amount,
        p.status,
        p.chapa_status,
        p.chapa_ref,
        p.chapa_reference,
        p.chapa_response,
        p.created_at,
        p.updated_at,
        j.id as job_id,
        j.title as job_title,
        j.client_id,
        j.worker_id,
        COALESCE(cp.full_name, cu.email, 'Client') as client_name,
        COALESCE(wp.full_name, wu.email, 'Worker') as worker_name
      FROM payments p
      JOIN jobs j ON p.job_id = j.id
      JOIN users cu ON j.client_id = cu.id
      JOIN users wu ON j.worker_id = wu.id
      LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
      LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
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
    const fallbackReceiptPath = `/api/payments/${payment.payment_id}/receipt?format=summary`;
    const paymentSummary = {
      paymentId: payment.payment_id,
      jobId: payment.job_id,
      jobTitle: payment.job_title,
      clientName: payment.client_name,
      workerName: payment.worker_name,
      amount: Number(payment.amount || 0),
      commissionAmount: Number(payment.commission_amount || 0),
      netAmount: Number(payment.net_amount || 0),
      txRef: payment.chapa_ref,
      chapaReference,
      chapaStatus: payment.chapa_status,
      paymentMethod:
        storedResponse?.data?.method ||
        storedResponse?.method ||
        storedResponse?.data?.payment_type ||
        null,
      currency: storedResponse?.data?.currency || "ETB",
      settledAt: payment.updated_at || payment.created_at,
    };

    if (req.nextUrl.searchParams.get("format") === "json") {
      return NextResponse.json({
        success: true,
        provider: "chapa",
        txRef: payment.chapa_ref,
        reference: chapaReference,
        receiptUrl: resolvedUrl || fallbackReceiptPath,
        officialChapaUrl: chapaReceiptUrl,
        reachableOnChapa: Boolean(resolvedUrl),
        paymentSummary,
      });
    }

    if (req.nextUrl.searchParams.get("format") !== "summary" && resolvedUrl) {
      return NextResponse.redirect(resolvedUrl, 307);
    }

    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>DireSkill Payment Receipt — ${esc(payment.chapa_ref || payment.payment_id)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 24px; }
    .card { max-width: 640px; margin: 0 auto; background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 28px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #052e16; color: #4ade80; border: 1px solid #166534; }
    h1 { font-size: 20px; margin: 12px 0 4px; }
    .muted { color: #a1a1aa; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
    td { padding: 10px 0; border-bottom: 1px solid #27272a; }
    td:last-child { text-align: right; font-family: ui-monospace, monospace; font-weight: 600; }
    .actions { margin-top: 20px; display: flex; gap: 10px; flex-wrap: wrap; }
    .btn { display: inline-block; padding: 10px 16px; border-radius: 10px; font-size: 13px; font-weight: 700; text-decoration: none; background: #4ade80; color: #052e16; }
    .btn-sec { background: #27272a; color: #f4f4f5; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Verified Chapa Settlement</span>
    <h1>Official Payment Receipt</h1>
    <p class="muted">${esc(payment.job_title)}</p>
    <table>
      <tr><td>Merchant Ref (tx_ref)</td><td>${esc(payment.chapa_ref || "—")}</td></tr>
      <tr><td>Chapa Reference</td><td>${esc(chapaReference || "—")}</td></tr>
      <tr><td>Payer (Client)</td><td>${esc(payment.client_name)}</td></tr>
      <tr><td>Payee (Worker)</td><td>${esc(payment.worker_name)}</td></tr>
      <tr><td>Gross Amount</td><td>ETB ${esc(paymentSummary.amount.toLocaleString())}</td></tr>
      <tr><td>Platform Commission</td><td>ETB ${esc(paymentSummary.commissionAmount.toLocaleString())}</td></tr>
      <tr><td>Net Worker Settlement</td><td>ETB ${esc(paymentSummary.netAmount.toLocaleString())}</td></tr>
      <tr><td>Gateway Status</td><td>${esc(payment.chapa_status || "success")}</td></tr>
      <tr><td>Settled At</td><td>${esc(new Date(paymentSummary.settledAt).toUTCString())}</td></tr>
    </table>
    <div class="actions">
      ${chapaReceiptUrl ? `<a class="btn" href="${esc(chapaReceiptUrl)}" target="_blank" rel="noopener noreferrer">Open Hosted Chapa Receipt</a>` : ""}
    </div>
  </div>
</body>
</html>`;

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[RECEIPT_API_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json(
      { error: "Failed to fetch official Chapa receipt." },
      { status: 500 },
    );
  }
}
