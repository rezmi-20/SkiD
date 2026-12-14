import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission, AdminAuthorizationError } from "@/lib/admin-authorization";
import { fetchStoredUpload } from "@/lib/cloudinary-private";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

const isUuid = (val: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; messageId: string }> }
) {
  try {
    await requireAdminPermission("disputes.read");
    const { id, messageId } = await params;
    if (!isUuid(id) || !isUuid(messageId)) {
      return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
    }

    const rows = await sql`
      SELECT attachment_url, media_type
      FROM dispute_chat_messages
      WHERE id = ${messageId}
        AND dispute_id = ${id}
        AND attachment_url IS NOT NULL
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
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Unable to load attachment." }, { status: 500 });
  }
}
