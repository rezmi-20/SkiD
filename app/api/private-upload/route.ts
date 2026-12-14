import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import { isChatEnabledAdminRole } from "@/lib/admin-chat";
import { sql } from "@/lib/db";
import { detectFileType } from "@/lib/file-signatures";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import {
  createPrivateCloudinaryUploadSignature,
  normalizePrivateUploadMimeType,
  PRIVATE_UPLOAD_MAX_SIZE_BY_MIME,
} from "@/lib/private-upload-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function uploadError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (session?.user?.id) {
      if (!session.user.emailVerified) return uploadError("Verify your email before uploading attachments.", 403);
      if (session.user.role !== "client" && session.user.role !== "worker") return uploadError("This account cannot upload private attachments.", 403);
      const account = await sql`SELECT is_suspended FROM users WHERE id = ${session.user.id} LIMIT 1`;
      if (!account[0] || account[0].is_suspended) return uploadError("This account cannot upload attachments.", 403);
    } else {
      const admin = await getAdminPrincipal();
      if (!admin) return uploadError("Unauthorized", 401);
      if (!isChatEnabledAdminRole(admin.role)) return uploadError("Your admin role cannot send chat attachments.", 403);
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return uploadError("No file provided", 400);

    const bytes = Buffer.from(await file.arrayBuffer());
    const detected = detectFileType(bytes);
    const normalizedMime = normalizePrivateUploadMimeType(file.type, file.name) || detected || "";

    const maxSize = PRIVATE_UPLOAD_MAX_SIZE_BY_MIME[normalizedMime];
    if (!maxSize) return uploadError("Unsupported file format.", 400);
    if (file.size <= 0 || file.size > maxSize) {
      const maxMb = Math.round(maxSize / (1024 * 1024));
      return uploadError(`File exceeds the ${maxMb} MB allowed limit.`, 400);
    }

    const isValidFormat =
      detected === normalizedMime ||
      (detected === "video/webm" && normalizedMime === "audio/webm") ||
      (detected === "video/ogg" && normalizedMime === "audio/ogg") ||
      (detected === "video/mp4" && (normalizedMime === "audio/mp4" || normalizedMime === "video/quicktime")) ||
      (detected === "video/quicktime" && normalizedMime === "video/mp4");
    if (!isValidFormat) return uploadError("The file content does not match its declared format.", 400);

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) return uploadError("Private file storage is not configured.", 503);

    const { params, signature, resourceType } = createPrivateCloudinaryUploadSignature(normalizedMime, apiSecret);
    const uploadForm = new FormData();
    uploadForm.append("file", new Blob([bytes], { type: normalizedMime }), file.name || "attachment");
    for (const [key, value] of Object.entries(params)) uploadForm.append(key, String(value));
    uploadForm.append("api_key", apiKey);
    uploadForm.append("signature", signature);

    const upstream = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`, {
      method: "POST",
      body: uploadForm,
      signal: AbortSignal.timeout(45000),
    });
    if (!upstream.ok) return uploadError("Private file storage is temporarily unavailable.", 503);

    const uploaded = await upstream.json();
    if (typeof uploaded.secure_url !== "string" || !isAuthenticatedCloudinaryUrl(uploaded.secure_url)) {
      console.error("[PRIVATE_UPLOAD_INVALID_CLOUDINARY_RESPONSE]");
      return uploadError("Private file storage could not confirm restricted access.", 502);
    }

    return NextResponse.json({
      url: uploaded.secure_url,
      fileName: file.name.replace(/[\r\n\0]/g, "").slice(0, 255),
      mimeType: normalizedMime,
      fileSize: bytes.length,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[PRIVATE_UPLOAD_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return uploadError("Private upload could not be completed.", 500);
  }
}
