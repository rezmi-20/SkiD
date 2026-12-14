import { NextRequest, NextResponse } from "next/server";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import { isChatEnabledAdminRole } from "@/lib/admin-chat";
import { fetchStoredUpload } from "@/lib/cloudinary-private";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ threadId: string; messageId: string }> }
) {
  const admin = await getAdminPrincipal();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isChatEnabledAdminRole(admin.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { threadId, messageId } = await params;
  if (!isUuid(threadId) || !isUuid(messageId)) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  const rows = await sql`
    SELECT aum.attachment_url, aum.media_type
    FROM admin_user_messages aum
    JOIN admin_user_threads t ON t.id = aum.thread_id
    WHERE aum.id = ${messageId}
      AND aum.thread_id = ${threadId}
      AND t.admin_role = ${admin.role}
      AND aum.attachment_url IS NOT NULL
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return NextResponse.json({ error: "Attachment not found." }, { status: 404 });

  const upstream = await fetchStoredUpload(row.attachment_url, req.headers.get("range"));
  if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
    return NextResponse.json({ error: "Unable to load attachment." }, { status: 502 });
  }

  const contentType =
    row.media_type === "video"
      ? upstream.headers.get("content-type") || "video/mp4"
      : row.media_type === "audio"
      ? upstream.headers.get("content-type") || "audio/webm"
      : row.media_type === "file"
      ? upstream.headers.get("content-type") || "application/pdf"
      : upstream.headers.get("content-type") || "application/octet-stream";

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Disposition": "inline",
    "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers["Content-Range"] = contentRange;
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers["Content-Length"] = contentLength;

  return new NextResponse(upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers,
  });
}
