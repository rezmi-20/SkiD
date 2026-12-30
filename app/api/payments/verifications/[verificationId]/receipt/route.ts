import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";
import { fetchStoredUpload } from "@/lib/cloudinary-private";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ verificationId: string }> },
) {
  const session = await auth();
  const admin = await getAdminPrincipal().catch(() => null);
  if (!session?.user?.id && !admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { verificationId } = await params;
  const rows = await sql`
    SELECT
      id,
      client_id,
      worker_id,
      status,
      receipt_file_url,
      receipt_mime_type,
      receipt_file_name
    FROM payment_verification_requests
    WHERE id = ${verificationId}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const isClientOwner = session?.user?.id === row.client_id;
  const isApprovedWorker = row.status === "approved" && session?.user?.id === row.worker_id;
  const isPaymentAdmin = Boolean(admin && hasAdminPermission(admin, "payment_cases.read"));
  if (!isClientOwner && !isApprovedWorker && !isPaymentAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const upstream = await fetchStoredUpload(row.receipt_file_url, req.headers.get("range"));
  if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
    return NextResponse.json({ error: "Unable to load receipt" }, { status: 502 });
  }

  const responseHeaders: Record<string, string> = {
    "Content-Type": row.receipt_mime_type || upstream.headers.get("content-type") || "application/octet-stream",
    "Content-Disposition": `inline; filename="${String(row.receipt_file_name || "receipt").replace(/"/g, "")}"`,
    "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
  };
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) responseHeaders["Content-Range"] = contentRange;
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) responseHeaders["Content-Length"] = contentLength;

  return new NextResponse(upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers: responseHeaders,
  });
}
