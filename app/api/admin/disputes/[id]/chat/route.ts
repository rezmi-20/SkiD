import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminPermission, AdminAuthorizationError } from "@/lib/admin-authorization";
import { isChatEnabledAdminRole } from "@/lib/admin-chat";
import { sql } from "@/lib/db";
import { notifyUser } from "@/lib/notifications";
import { isTrustedUploadReference } from "@/lib/security";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import { DISPUTE_TERMINAL_STATUSES } from "@/lib/dispute-constants";
import { z } from "zod";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

const postSchema = z
  .object({
    partyRole: z.enum(["client", "worker"]),
    body: z.string().max(5000).nullish(),
    imageUrl: z.string().max(2048).nullish(),
    mediaType: z.enum(["image", "video", "audio", "file"]).nullish(),
    fileName: z.string().max(255).nullish(),
    mimeType: z.string().max(120).nullish(),
    fileSize: z.number().int().positive().nullish(),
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
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminPermission("disputes.read");
    const { id } = await params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid dispute ID." }, { status: 400 });
    }

    const activeParty = req.nextUrl.searchParams.get("party");
    const disputeRows = await sql`
      SELECT id, status, assigned_admin_id
      FROM disputes
      WHERE id = ${id}
      LIMIT 1
    `;
    const dispute = disputeRows[0];
    if (!dispute) return NextResponse.json({ error: "Dispute not found." }, { status: 404 });

    if (
      isChatEnabledAdminRole(admin.role) &&
      (activeParty === "client" || activeParty === "worker")
    ) {
      await sql`
        UPDATE dispute_chat_messages
        SET is_read_by_admin = TRUE
        WHERE dispute_id = ${id}
          AND party_role = ${activeParty}
          AND sender_type != 'admin'
          AND is_read_by_admin = FALSE
      `;
    }

    const rows = await sql`
      SELECT
        id,
        party_role,
        sender_type,
        sender_name,
        body,
        attachment_url,
        attachment_name,
        media_type,
        is_read_by_party,
        is_read_by_admin,
        created_at
      FROM dispute_chat_messages
      WHERE dispute_id = ${id}
      ORDER BY created_at ASC
    `;

    const serialize = (m: any) => ({
      id: m.id,
      party_role: m.party_role,
      sender_type: m.sender_type,
      sender_name: m.sender_name || (m.sender_type === "admin" ? "DireSkill Dispute Admin" : m.party_role),
      body: m.body || "",
      attachment_url: m.attachment_url ? `/api/admin/disputes/${id}/chat/attachment/${m.id}` : null,
      attachment_name: m.attachment_name || null,
      media_type: m.media_type || null,
      is_read_by_party: Boolean(m.is_read_by_party),
      is_read_by_admin: Boolean(m.is_read_by_admin),
      created_at: m.created_at,
    });

    const clientMessages = rows.filter((r: any) => r.party_role === "client").map(serialize);
    const workerMessages = rows.filter((r: any) => r.party_role === "worker").map(serialize);
    const unreadClientCount = rows.filter(
      (r: any) => r.party_role === "client" && r.sender_type !== "admin" && !r.is_read_by_admin
    ).length;
    const unreadWorkerCount = rows.filter(
      (r: any) => r.party_role === "worker" && r.sender_type !== "admin" && !r.is_read_by_admin
    ).length;

    return NextResponse.json({
      clientMessages,
      workerMessages,
      unreadClientCount,
      unreadWorkerCount,
      canSend:
        isChatEnabledAdminRole(admin.role) &&
        dispute.assigned_admin_id === admin.id &&
        !(DISPUTE_TERMINAL_STATUSES as readonly string[]).includes(String(dispute.status || "")),
    });
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[ADMIN_DISPUTE_CHAT_GET_ERROR]", error);
    return NextResponse.json({ error: "Failed to load dispute chat threads." }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminPermission("disputes.review");
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json(
        { error: "Super Admins have oversight-only access and cannot chat directly with users." },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid dispute ID." }, { status: 400 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = postSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid message payload." }, { status: 400 });
    }

    const body = parsed.data.body?.trim() || "";
    const imageUrl = parsed.data.imageUrl || undefined;
    if (!body && !imageUrl) {
      return NextResponse.json({ error: "Message or attachment is required." }, { status: 400 });
    }
    if (imageUrl && (!isTrustedUploadReference(imageUrl) || !isAuthenticatedCloudinaryUrl(imageUrl))) {
      return NextResponse.json({ error: "Attachments must use private upload storage." }, { status: 400 });
    }

    const disputeRows = await sql`
      SELECT id, status, assigned_admin_id, client_id, worker_id, title
      FROM disputes
      WHERE id = ${id}
      LIMIT 1
    `;
    const dispute = disputeRows[0];
    if (!dispute) return NextResponse.json({ error: "Dispute not found." }, { status: 404 });
    if ((DISPUTE_TERMINAL_STATUSES as readonly string[]).includes(String(dispute.status || ""))) {
      return NextResponse.json({ error: "This dispute is resolved and read-only." }, { status: 409 });
    }
    if (dispute.assigned_admin_id !== admin.id) {
      return NextResponse.json(
        { error: "Claim and assign this dispute case to yourself before messaging parties." },
        { status: 403 }
      );
    }

    const partyRole = parsed.data.partyRole;
    const finalMediaType = imageUrl ? inferMediaType(imageUrl, parsed.data.mediaType) : null;
    const senderName = admin.fullName || "DireSkill Dispute Admin";

    const inserted = await sql`
      INSERT INTO dispute_chat_messages (
        dispute_id, party_role, sender_type, sender_admin_id, sender_name, body,
        attachment_url, attachment_name, attachment_mime_type, attachment_size, media_type,
        is_read_by_party, is_read_by_admin
      )
      VALUES (
        ${id},
        ${partyRole},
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
      RETURNING id, party_role, sender_type, sender_name, body, attachment_name, media_type, created_at
    `;

    await sql`UPDATE disputes SET updated_at = NOW() WHERE id = ${id}`;
    await sql`
      INSERT INTO dispute_events (dispute_id, actor_type, actor_id, event_type, metadata)
      VALUES (
        ${id},
        'admin',
        ${admin.id},
        ${`${partyRole}_chat_message_sent`},
        ${JSON.stringify({ partyRole, hasAttachment: Boolean(imageUrl) })}
      )
    `;

    const recipientId = partyRole === "client" ? dispute.client_id : dispute.worker_id;
    await notifyUser(
      recipientId,
      "Message from DireSkill Dispute Admin",
      body || `DireSkill Dispute Admin sent an attachment regarding "${dispute.title}".`,
      `/${partyRole}/messages/dispute-${id}`
    );

    revalidatePath(`/${partyRole}/messages`);
    revalidatePath(`/${partyRole}/messages/dispute-${id}`);
    revalidatePath(`/admin/disputes/${id}`);

    const row = inserted[0];
    return NextResponse.json(
      {
        message: {
          id: row.id,
          party_role: row.party_role,
          sender_type: row.sender_type,
          sender_name: row.sender_name || senderName,
          body: row.body || "",
          attachment_url: imageUrl ? `/api/admin/disputes/${id}/chat/attachment/${row.id}` : null,
          attachment_name: row.attachment_name || null,
          media_type: row.media_type || null,
          is_read_by_party: false,
          is_read_by_admin: true,
          created_at: row.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AdminAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[ADMIN_DISPUTE_CHAT_POST_ERROR]", error);
    return NextResponse.json({ error: "Failed to send message." }, { status: 500 });
  }
}
