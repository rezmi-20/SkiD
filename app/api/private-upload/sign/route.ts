import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import { isChatEnabledAdminRole } from "@/lib/admin-chat";
import { sql } from "@/lib/db";
import {
  createPrivateCloudinaryUploadSignature,
  normalizePrivateUploadMimeType,
  PRIVATE_UPLOAD_MAX_SIZE_BY_MIME,
} from "@/lib/private-upload-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function signError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (session?.user?.id) {
      if (!session.user.emailVerified) return signError("Verify your email before uploading attachments.", 403);
      if (session.user.role !== "client" && session.user.role !== "worker") {
        return signError("This account cannot upload private attachments.", 403);
      }
      const account = await sql`SELECT is_suspended FROM users WHERE id = ${session.user.id} LIMIT 1`;
      if (!account[0] || account[0].is_suspended) {
        return signError("This account cannot upload attachments.", 403);
      }
    } else {
      const admin = await getAdminPrincipal();
      if (!admin) return signError("Unauthorized", 401);
      if (!isChatEnabledAdminRole(admin.role)) {
        return signError("Your admin role cannot send chat attachments.", 403);
      }
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return signError("Invalid upload metadata.", 400);
    }

    const fileName = typeof body.fileName === "string" ? body.fileName : "";
    const fileSize = Number(body.fileSize);
    const mimeType = normalizePrivateUploadMimeType(
      typeof body.mimeType === "string" ? body.mimeType : "",
      fileName,
    );

    const maxSize = PRIVATE_UPLOAD_MAX_SIZE_BY_MIME[mimeType];
    if (!maxSize) {
      return signError("Unsupported file format. Please upload PNG, JPG, WebP, GIF, MP4, MOV, WebM, audio, or PDF.", 400);
    }
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > maxSize) {
      const maxMb = Math.round(maxSize / (1024 * 1024));
      return signError(`File exceeds the ${maxMb} MB allowed limit.`, 400);
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      return signError("Private file storage is not configured.", 503);
    }

    const { params, signature, resourceType } = createPrivateCloudinaryUploadSignature(mimeType, apiSecret);

    return NextResponse.json(
      {
        cloudName,
        apiKey,
        signature,
        resourceType,
        params,
        normalizedMimeType: mimeType,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[PRIVATE_UPLOAD_SIGN_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return signError("Could not authorize file upload.", 500);
  }
}
