import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import { getAdminChatDisplayName, isChatEnabledAdminRole } from "@/lib/admin-chat";
import { sql } from "@/lib/db";
import { notifyUser } from "@/lib/notifications";
import { isTrustedUploadReference } from "@/lib/security";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import { z } from "zod";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

const sendSchema = z
  .object({
    body: z.string().max(5000).nullish(),
    imageUrl: z.string().max(2048).nullish(),
    mediaType: z.enum(["image", "video", "audio", "file"]).nullish(),
    fileName: z.string().max(255).nullish(),
    mimeType: z.string().max(120).nullish(),
    fileSize: z.number().int().positive().nullish(),
  })
  .strict();

const patchSchema = z
  .object({
    status: z.enum(["open", "closed"]),
    subject: z.string().max(255).nullish(),
  })
  .strict();

function inferMediaType(imageUrl?: string, mediaType?: "image" | "video" | "audio" | "file" | null) {
  let finalMediaType = mediaType || "image";
  if (imageUrl && !mediaType) {
    const lower = imageUrl.toLowerCase();
    if (lower.endsWith(".mp4") || lower.endsWith(".mov") || lower.includes("/video/")) {
      finalMediaType = "video";
    } else if (lower.endsWith(".webm") || lower.endsWith(".ogg") || lower.endsWith(".mp3") || lower.endsWith(".wav") || lower.includes("/audio/")) {
      finalMediaType = "audio";
    } else if (lower.endsWith(".pdf") || lower.includes("/raw/")) {
      finalMediaType = "file";
    }
  }
  return finalMediaType;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  try {
    const admin = await getAdminPrincipal();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json({ error: "Super Admins cannot access user chat threads." }, { status: 403 });
    }

    const { threadId } = await params;
    if (!uuidSchema.safeParse(threadId).success) {
      return NextResponse.json({ error: "Invalid thread ID." }, { status: 400 });
    }

    const threadRows = await sql`
      SELECT
        t.*,
        COALESCE(cp.full_name, wp.full_name, u.email) AS user_name,
        u.email AS user_email,
        u.role AS user_role,
        COALESCE(cp.avatar_url, wp.avatar_url) AS user_avatar
      FROM admin_user_threads t
      JOIN users u ON u.id = t.user_id
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE t.id = ${threadId}
        AND t.admin_role = ${admin.role}
      LIMIT 1
    `;
    const thread = threadRows[0];
    if (!thread) return NextResponse.json({ error: "Thread not found." }, { status: 404 });

    await sql`
      UPDATE admin_user_messages
      SET is_read_by_admin = TRUE
      WHERE thread_id = ${threadId}
        AND sender_type = 'user'
        AND is_read_by_admin = FALSE
    `;

    const messages = await sql`
      SELECT id, sender_type, sender_name, body, attachment_url, attachment_name, media_type, is_read_by_user, is_read_by_admin, created_at
      FROM admin_user_messages
      WHERE thread_id = ${threadId}
      ORDER BY created_at ASC
    `;

    return NextResponse.json({
      thread,
      messages: messages.map((m: any) => ({
        id: m.id,
        sender_type: m.sender_type,
        sender_name:
          m.sender_type === "admin"
            ? m.sender_name || getAdminChatDisplayName(thread.admin_role)
            : m.sender_name || thread.user_name || "User",
        body: m.body || "",
        attachment_url: m.attachment_url ? `/api/admin/messages/${threadId}/attachment/${m.id}` : null,
        attachment_name: m.attachment_name || null,
        media_type: m.media_type || null,
        is_read_by_user: Boolean(m.is_read_by_user),
        is_read_by_admin: Boolean(m.is_read_by_admin),
        created_at: m.created_at,
      })),
    });
  } catch (error) {
    console.error("[ADMIN_THREAD_GET_ERROR]", error);
    return NextResponse.json({ error: "Failed to load thread messages." }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  try {
    const admin = await getAdminPrincipal();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json({ error: "Super Admins cannot send messages to users." }, { status: 403 });
    }

    const { threadId } = await params;
    if (!uuidSchema.safeParse(threadId).success) {
      return NextResponse.json({ error: "Invalid thread ID." }, { status: 400 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = sendSchema.safeParse(rawBody);
    if (!parsed.success) return NextResponse.json({ error: "Invalid message payload." }, { status: 400 });

    const body = parsed.data.body?.trim() || "";
    const imageUrl = parsed.data.imageUrl || undefined;
    if (!body && !imageUrl) {
      return NextResponse.json({ error: "Message or attachment is required." }, { status: 400 });
    }
    if (imageUrl && (!isTrustedUploadReference(imageUrl) || !isAuthenticatedCloudinaryUrl(imageUrl))) {
      return NextResponse.json({ error: "Attachments must use private upload storage." }, { status: 400 });
    }

    const threadRows = await sql`
      SELECT t.id, t.user_id, t.admin_role, u.role AS user_role
      FROM admin_user_threads t
      JOIN users u ON u.id = t.user_id
      WHERE t.id = ${threadId}
        AND t.admin_role = ${admin.role}
      LIMIT 1
    `;
    const thread = threadRows[0];
    if (!thread) return NextResponse.json({ error: "Thread not found." }, { status: 404 });

    const finalMediaType = imageUrl ? inferMediaType(imageUrl, parsed.data.mediaType) : null;
    const senderName = admin.fullName || getAdminChatDisplayName(admin.role);

    const inserted = await sql`
      INSERT INTO admin_user_messages (
        thread_id, sender_type, sender_admin_id, sender_name, body,
        attachment_url, attachment_name, attachment_mime_type, attachment_size, media_type,
        is_read_by_user, is_read_by_admin
      )
      VALUES (
        ${threadId},
        'admin',
        ${admin.id},
        ${senderName},
        ${body || null},
        ${imageUrl || null},
        ${parsed.data.fileName || null},
        ${parsed.data.mimeType || null},
        ${parsed.data.fileSize ?? null},
        ${finalMediaType},
        FALSE,
        TRUE
      )
      RETURNING id, sender_type, sender_name, body, attachment_name, media_type, created_at
    `;

    await sql`
      UPDATE admin_user_threads
      SET status = 'open',
          assigned_admin_id = COALESCE(assigned_admin_id, ${admin.id}),
          last_message_at = NOW()
      WHERE id = ${threadId}
    `;

    await notifyUser(
      thread.user_id,
      getAdminChatDisplayName(admin.role),
      body || `${senderName} sent an attachment.`,
      `/${thread.user_role}/messages/adminchat-${threadId}`
    );

    revalidatePath("/admin/messages");
    revalidatePath(`/${thread.user_role}/messages`);
    revalidatePath(`/${thread.user_role}/messages/adminchat-${threadId}`);

    const row = inserted[0];
    return NextResponse.json(
      {
        message: {
          id: row.id,
          sender_type: row.sender_type,
          sender_name: row.sender_name || senderName,
          body: row.body || "",
          attachment_url: imageUrl ? `/api/admin/messages/${threadId}/attachment/${row.id}` : null,
          attachment_name: row.attachment_name || null,
          media_type: row.media_type || null,
          is_read_by_user: false,
          is_read_by_admin: true,
          created_at: row.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[ADMIN_THREAD_POST_ERROR]", error);
    return NextResponse.json({ error: "Failed to send message." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  try {
    const admin = await getAdminPrincipal();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json({ error: "Super Admins cannot modify user chats." }, { status: 403 });
    }

    const { threadId } = await params;
    if (!uuidSchema.safeParse(threadId).success) {
      return NextResponse.json({ error: "Invalid thread ID." }, { status: 400 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(rawBody);
    if (!parsed.success) return NextResponse.json({ error: "Invalid status update." }, { status: 400 });

    const rows = await sql`
      UPDATE admin_user_threads
      SET status = ${parsed.data.status},
          subject = COALESCE(NULLIF(${parsed.data.subject?.trim() || ""}, ''), subject)
      WHERE id = ${threadId}
        AND admin_role = ${admin.role}
      RETURNING *
    `;
    if (!rows[0]) return NextResponse.json({ error: "Thread not found." }, { status: 404 });

    revalidatePath("/admin/messages");
    revalidatePath("/client/messages");
    revalidatePath("/worker/messages");

    return NextResponse.json({ thread: rows[0] });
  } catch (error) {
    console.error("[ADMIN_THREAD_PATCH_ERROR]", error);
    return NextResponse.json({ error: "Failed to update thread status." }, { status: 500 });
  }
}
