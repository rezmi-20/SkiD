import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { filterContactInfo } from "@/lib/filterContactInfo";
import { isTrustedUploadReference } from "@/lib/security";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import { getAdminChatDisplayName, getAdminChatTeamBadge } from "@/lib/admin-chat";
import { z } from "zod";

const DISPUTE_TERMINAL_STATUSES = ["resolved_for_client", "resolved_for_worker", "resolved_partial", "dismissed"];
const uuidSchema = z.string().uuid();

const messageSchema = z.object({
  body: z.string().max(5000).nullish(),
  imageUrl: z.string().max(2048).nullish(),
  mediaType: z.enum(["image", "video", "audio", "file"]).nullish(),
  fileName: z.string().max(255).nullish(),
  mimeType: z.string().max(120).nullish(),
  fileSize: z.number().int().positive().nullish(),
}).strict();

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

async function handleDisputeChatGet(disputeId: string, userId: string, conversationKey: string, userName?: string | null) {
  if (!uuidSchema.safeParse(disputeId).success) {
    return NextResponse.json({ error: "Invalid dispute chat identifier." }, { status: 400 });
  }
  const disputeRows = await sql`
    SELECT d.id, d.title, d.status, d.client_id, d.worker_id, d.contract_id, j.title AS job_title
    FROM disputes d
    JOIN jobs j ON j.id = d.job_id
    WHERE d.id = ${disputeId}
    LIMIT 1
  `;
  const dispute = disputeRows[0];
  if (!dispute) return NextResponse.json({ error: "Dispute not found." }, { status: 404 });
  const partyRole = dispute.client_id === userId ? "client" : dispute.worker_id === userId ? "worker" : null;
  if (!partyRole) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await sql`
    UPDATE dispute_chat_messages
    SET is_read_by_party = TRUE
    WHERE dispute_id = ${disputeId}
      AND party_role = ${partyRole}
      AND sender_type = 'admin'
      AND is_read_by_party = FALSE
  `;

  const rows = await sql`
    SELECT id, sender_type, sender_name, body, attachment_url, attachment_name, media_type, is_read_by_party, is_read_by_admin, created_at
    FROM dispute_chat_messages
    WHERE dispute_id = ${disputeId}
      AND party_role = ${partyRole}
    ORDER BY created_at ASC
  `;

  return NextResponse.json({
    messages: rows.map((m: any) => ({
      id: m.id,
      conversation_id: conversationKey,
      sender_id: m.sender_type === "admin" ? "dispute-admin" : userId,
      sender_name: m.sender_type === "admin" ? m.sender_name || "DireSkill Dispute Admin" : userName || "You",
      sender_role: m.sender_type === "admin" ? "admin" : partyRole,
      body: m.body || "",
      image_url: m.attachment_url ? `/api/conversations/${conversationKey}/messages/${m.id}/attachment` : null,
      attachment_name: m.attachment_name || null,
      media_type: m.media_type,
      is_read: m.sender_type === "admin" ? m.is_read_by_party : m.is_read_by_admin,
      created_at: m.created_at,
    })),
    jobContext: null,
    disputeContext: {
      disputeId: dispute.id,
      title: dispute.title,
      jobTitle: dispute.job_title,
      status: dispute.status,
      isTerminal: DISPUTE_TERMINAL_STATUSES.includes(String(dispute.status || "")),
      partyRole,
      contractId: dispute.contract_id || null,
    },
  });
}

async function handleAdminDirectGet(threadId: string, userId: string, conversationKey: string, userName?: string | null, userRole?: string | null) {
  if (!uuidSchema.safeParse(threadId).success) {
    return NextResponse.json({ error: "Invalid admin chat identifier." }, { status: 400 });
  }
  const threadRows = await sql`
    SELECT id, user_id, admin_role, subject, status
    FROM admin_user_threads
    WHERE id = ${threadId}
      AND user_id = ${userId}
      AND admin_role != 'super_admin'
    LIMIT 1
  `;
  const thread = threadRows[0];
  if (!thread) return NextResponse.json({ error: "Admin conversation not found." }, { status: 404 });

  await sql`
    UPDATE admin_user_messages
    SET is_read_by_user = TRUE
    WHERE thread_id = ${threadId}
      AND sender_type = 'admin'
      AND is_read_by_user = FALSE
  `;

  const rows = await sql`
    SELECT id, sender_type, sender_name, body, attachment_url, attachment_name, media_type, is_read_by_user, is_read_by_admin, created_at
    FROM admin_user_messages
    WHERE thread_id = ${threadId}
    ORDER BY created_at ASC
  `;

  return NextResponse.json({
    messages: rows.map((m: any) => ({
      id: m.id,
      conversation_id: conversationKey,
      sender_id: m.sender_type === "admin" ? `admin-${thread.admin_role}` : userId,
      sender_name: m.sender_type === "admin" ? m.sender_name || getAdminChatDisplayName(thread.admin_role) : userName || "You",
      sender_role: m.sender_type === "admin" ? "admin" : userRole || "client",
      body: m.body || "",
      image_url: m.attachment_url ? `/api/conversations/${conversationKey}/messages/${m.id}/attachment` : null,
      attachment_name: m.attachment_name || null,
      media_type: m.media_type,
      is_read: m.sender_type === "admin" ? m.is_read_by_user : m.is_read_by_admin,
      created_at: m.created_at,
    })),
    jobContext: null,
    adminThreadContext: {
      threadId: thread.id,
      adminRole: thread.admin_role,
      adminLabel: getAdminChatDisplayName(thread.admin_role),
      teamBadge: getAdminChatTeamBadge(thread.admin_role),
      subject: thread.subject || null,
      status: thread.status,
      isClosed: thread.status === "closed",
    },
  });
}

// GET /api/conversations/[id]/messages
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const userId = session.user.id;

    const senderName = typeof session.user.name === "string" ? session.user.name : null;
    const senderRole = typeof session.user.role === "string" ? session.user.role : null;

    if (id.startsWith("dispute-")) {
      return handleDisputeChatGet(id.slice("dispute-".length), userId, id, senderName);
    }
    if (id.startsWith("adminchat-")) {
      return handleAdminDirectGet(id.slice("adminchat-".length), userId, id, senderName, senderRole);
    }

    // Verify user is part of this conversation
    const conv = await sql`
      SELECT id, client_id, worker_id FROM conversations
      WHERE id = ${id} AND (client_id = ${userId} OR worker_id = ${userId})
    `;
    if (conv.length === 0) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const convRow = conv[0];

    // Mark incoming messages as read for this user
    await sql`
      UPDATE messages
      SET is_read = TRUE, read_at = NOW()
      WHERE conversation_id = ${id}
        AND (sender_id IS NULL OR sender_id != ${userId})
        AND is_read = FALSE
    `;

    const messages = await sql`
      SELECT
        m.id,
        m.sender_id,
        m.body,
        m.image_url,
        m.created_at,
        COALESCE(m.is_read, FALSE) AS is_read,
        m.read_at,
        COALESCE(m.media_type, 'image') AS media_type,
        COALESCE(m.is_system, FALSE) AS is_system,
        m.event_type,
        m.action_url,
        m.metadata,
        COALESCE(wp.full_name, cp.full_name, u.email, 'DireSkill System') AS sender_name,
        CASE
          WHEN u.role = 'worker' THEN CASE
            WHEN EXISTS (
              SELECT 1
              FROM conversations c
              JOIN jobs accepted_job ON accepted_job.worker_id = c.worker_id AND accepted_job.client_id = c.client_id
              WHERE c.id = m.conversation_id
                AND accepted_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
            ) THEN wp.avatar_url ELSE NULL END
          ELSE CASE
            WHEN EXISTS (
              SELECT 1 FROM conversations own_conversation
              WHERE own_conversation.id = m.conversation_id
                AND own_conversation.client_id = ${userId}
            ) THEN cp.avatar_url
            WHEN COALESCE(cp.is_verified, FALSE) = TRUE
              AND cp.verification_status = 'approved'
              AND EXISTS (
                SELECT 1
                FROM conversations c
                JOIN jobs accepted_job ON accepted_job.worker_id = c.worker_id AND accepted_job.client_id = c.client_id
                WHERE c.id = m.conversation_id
                  AND c.worker_id = ${userId}
                  AND accepted_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
              ) THEN cp.avatar_url
            ELSE NULL
          END
        END AS sender_avatar
      FROM messages m
      LEFT JOIN users u ON u.id = m.sender_id
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      WHERE m.conversation_id = ${id}
      ORDER BY m.created_at ASC
    `;

    const messagesForViewer = messages.map((message: any) => ({
      ...message,
      image_url: message.image_url && isAuthenticatedCloudinaryUrl(message.image_url)
        ? `/api/conversations/${id}/messages/${message.id}/attachment`
        : message.image_url,
    }));

    const latestJobs = await sql`
      SELECT
        j.id,
        j.title,
        j.status,
        j.budget,
        j.location,
        j.location_shared_before_signing,
        j.shared_latitude,
        j.shared_longitude,
        j.shared_location_label,
        j.location_shared_at,
        c.id AS contract_id,
        c.status AS contract_status,
        d.id AS dispute_id,
        d.status AS dispute_status,
        d.title AS dispute_title,
        dr.requested_from AS pending_response_from,
        dr.instruction AS pending_response_instruction
      FROM jobs j
      LEFT JOIN contracts c ON c.job_id = j.id
      LEFT JOIN LATERAL (
        SELECT id, status, title
        FROM disputes
        WHERE job_id = j.id
          AND status IN ('open', 'under_review', 'awaiting_client_response', 'awaiting_worker_response', 'evidence_review', 'escalated')
        ORDER BY created_at DESC
        LIMIT 1
      ) d ON true
      LEFT JOIN LATERAL (
        SELECT requested_from, instruction
        FROM dispute_responses
        WHERE dispute_id = d.id
          AND status = 'requested'
        ORDER BY created_at DESC
        LIMIT 1
      ) dr ON true
      WHERE j.client_id = ${convRow.client_id}
        AND j.worker_id = ${convRow.worker_id}
      ORDER BY
        CASE
          WHEN j.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'disputed') THEN 0
          WHEN j.status = 'pending' THEN 1
          ELSE 2
        END ASC,
        j.created_at DESC
      LIMIT 1
    `;
    const activeJob = latestJobs[0] ?? null;
    const isJobEnded = activeJob
      ? ["completed", "payment_pending", "paid", "closed", "cancelled", "rejected"].includes(String(activeJob.status || "").toLowerCase())
      : false;
    const jobContext = activeJob
      ? {
          id: activeJob.id,
          title: activeJob.title,
          status: activeJob.status,
          budget: activeJob.budget,
          contractId: activeJob.contract_id,
          contractStatus: activeJob.contract_status,
          disputeId: activeJob.dispute_id ?? null,
          disputeStatus: activeJob.dispute_status ?? null,
          disputeTitle: activeJob.dispute_title ?? null,
          pendingResponseFrom: activeJob.pending_response_from ?? null,
          pendingResponseInstruction: activeJob.pending_response_instruction ?? null,
          canShareLocation: ["accepted", "active", "in_progress"].includes(String(activeJob.status || "").toLowerCase()),
          locationShared: Boolean(activeJob.location_shared_before_signing) && !isJobEnded,
          sharedLatitude: Boolean(activeJob.location_shared_before_signing) && !isJobEnded ? activeJob.shared_latitude : null,
          sharedLongitude: Boolean(activeJob.location_shared_before_signing) && !isJobEnded ? activeJob.shared_longitude : null,
          sharedLocationLabel:
            Boolean(activeJob.location_shared_before_signing) && !isJobEnded
              ? activeJob.shared_location_label || activeJob.location
              : null,
        }
      : null;

    return NextResponse.json({ messages: messagesForViewer, jobContext }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("[MESSAGES_GET]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/conversations/[id]/messages
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const userId = session.user.id;

    if (id.startsWith("dispute-") || id.startsWith("adminchat-")) {
      const rawBody = await req.json().catch(() => null);
      if (!rawBody || typeof rawBody !== "object") {
        return NextResponse.json({ error: "Invalid message details." }, { status: 400 });
      }
      const parsed = messageSchema.safeParse(rawBody);
      if (!parsed.success) return NextResponse.json({ error: "Invalid message details." }, { status: 400 });
      const body = parsed.data.body?.trim() || "";
      const imageUrl = parsed.data.imageUrl || undefined;
      const mediaType = parsed.data.mediaType || undefined;
      if (!body && !imageUrl) {
        return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
      }
      if (imageUrl && (!isTrustedUploadReference(imageUrl) || !isAuthenticatedCloudinaryUrl(imageUrl))) {
        return NextResponse.json({ error: "Message attachments must use private upload storage." }, { status: 400 });
      }
      const finalMediaType = imageUrl ? inferMediaType(imageUrl, mediaType) : null;
      const attachmentName = parsed.data.fileName?.trim() || (imageUrl ? `attachment-${Date.now()}` : null);
      const attachmentMimeType = parsed.data.mimeType?.trim() || null;
      const attachmentSize = parsed.data.fileSize ?? null;

      if (id.startsWith("dispute-")) {
        const disputeId = id.slice("dispute-".length);
        if (!uuidSchema.safeParse(disputeId).success) {
          return NextResponse.json({ error: "Invalid dispute chat identifier." }, { status: 400 });
        }
        const disputeRows = await sql`
          SELECT id, status, client_id, worker_id FROM disputes WHERE id = ${disputeId} LIMIT 1
        `;
        const dispute = disputeRows[0];
        if (!dispute) return NextResponse.json({ error: "Dispute not found." }, { status: 404 });
        const partyRole = dispute.client_id === userId ? "client" : dispute.worker_id === userId ? "worker" : null;
        if (!partyRole) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        if (DISPUTE_TERMINAL_STATUSES.includes(String(dispute.status || ""))) {
          return NextResponse.json({ error: "This dispute is resolved and read-only." }, { status: 409 });
        }

        let evidenceId: string | null = null;
        if (imageUrl) {
          const fingerprint = createHash("sha256").update(imageUrl).digest("hex");
          const evRows = await sql`
            INSERT INTO dispute_evidence (
              dispute_id, uploaded_by, uploader_role, file_url, file_name, mime_type, file_size, storage_fingerprint
            )
            VALUES (
              ${disputeId},
              ${userId},
              ${partyRole},
              ${imageUrl},
              ${(attachmentName || "evidence-attachment").slice(0, 255)},
              ${(attachmentMimeType || (finalMediaType === "video" ? "video/mp4" : finalMediaType === "audio" ? "audio/webm" : finalMediaType === "image" ? "image/jpeg" : "application/pdf")).slice(0, 120)},
              ${Math.max(1, Number(attachmentSize || 1))},
              ${fingerprint}
            )
            RETURNING id
          `;
          evidenceId = evRows[0]?.id || null;
          await sql`
            INSERT INTO dispute_events (dispute_id, actor_type, actor_id, event_type, metadata)
            VALUES (
              ${disputeId},
              ${partyRole},
              ${userId},
              'evidence_uploaded',
              ${JSON.stringify({ evidenceId, via: "dispute_chat" })}
            )
          `;
        }

        const inserted = await sql`
          INSERT INTO dispute_chat_messages (
            dispute_id, party_role, sender_type, sender_user_id, sender_name, body,
            attachment_url, attachment_name, attachment_mime_type, attachment_size, media_type, evidence_id,
            is_read_by_party, is_read_by_admin
          )
          VALUES (
            ${disputeId},
            ${partyRole},
            ${partyRole},
            ${userId},
            ${session.user.name || (partyRole === "client" ? "Client" : "Worker")},
            ${body || null},
            ${imageUrl || null},
            ${attachmentName},
            ${attachmentMimeType},
            ${attachmentSize},
            ${finalMediaType},
            ${evidenceId},
            TRUE,
            FALSE
          )
          RETURNING id, body, attachment_name, media_type, created_at
        `;
        const row = inserted[0];

        if (dispute.status === `awaiting_${partyRole}_response` && (body.length >= 10 || evidenceId)) {
          await sql`
            UPDATE dispute_responses
            SET response_text = ${body || "[Evidence uploaded via DireSkill Dispute Admin chat]"},
                responded_by = ${userId},
                status = 'submitted',
                responded_at = NOW()
            WHERE dispute_id = ${disputeId}
              AND requested_from = ${partyRole}
              AND status IN ('requested', 'pending', 'overdue')
          `;
          await sql`
            UPDATE disputes
            SET status = 'evidence_review'::dispute_status,
                updated_at = NOW()
            WHERE id = ${disputeId}
              AND status = ${`awaiting_${partyRole}_response`}::dispute_status
          `;
          await sql`
            INSERT INTO dispute_events (dispute_id, actor_type, actor_id, event_type, old_status, new_status, metadata)
            VALUES (
              ${disputeId},
              ${partyRole},
              ${userId},
              ${`${partyRole}_response_submitted`},
              ${dispute.status},
              'evidence_review',
              ${JSON.stringify({ via: "dispute_chat", evidenceId })}
            )
          `;
        } else {
          await sql`UPDATE disputes SET updated_at = NOW() WHERE id = ${disputeId}`;
        }

        return NextResponse.json(
          {
            message: {
              id: row.id,
              conversation_id: id,
              sender_id: userId,
              sender_name: session.user.name || "You",
              sender_role: partyRole,
              body: row.body || "",
              image_url: imageUrl ? `/api/conversations/${id}/messages/${row.id}/attachment` : null,
              attachment_name: row.attachment_name || null,
              media_type: row.media_type,
              is_read: false,
              created_at: row.created_at,
            },
          },
          { status: 201 }
        );
      }

      const threadId = id.slice("adminchat-".length);
      if (!uuidSchema.safeParse(threadId).success) {
        return NextResponse.json({ error: "Invalid admin chat identifier." }, { status: 400 });
      }
      const threadRows = await sql`
        SELECT id, user_id, admin_role, status
        FROM admin_user_threads
        WHERE id = ${threadId}
          AND user_id = ${userId}
          AND admin_role != 'super_admin'
        LIMIT 1
      `;
      const thread = threadRows[0];
      if (!thread) return NextResponse.json({ error: "Admin conversation not found." }, { status: 404 });
      if (thread.status === "closed") {
        return NextResponse.json({ error: "This administration conversation is closed." }, { status: 409 });
      }

      const inserted = await sql`
        INSERT INTO admin_user_messages (
          thread_id, sender_type, sender_user_id, sender_name, body,
          attachment_url, attachment_name, attachment_mime_type, attachment_size, media_type,
          is_read_by_user, is_read_by_admin
        )
        VALUES (
          ${threadId},
          'user',
          ${userId},
          ${session.user.name || "User"},
          ${body || null},
          ${imageUrl || null},
          ${attachmentName},
          ${attachmentMimeType},
          ${attachmentSize},
          ${finalMediaType},
          TRUE,
          FALSE
        )
        RETURNING id, body, attachment_name, media_type, created_at
      `;
      await sql`UPDATE admin_user_threads SET last_message_at = NOW() WHERE id = ${threadId}`;
      const row = inserted[0];
      return NextResponse.json(
        {
          message: {
            id: row.id,
            conversation_id: id,
            sender_id: userId,
            sender_name: session.user.name || "You",
            sender_role: session.user.role || "client",
            body: row.body || "",
            image_url: imageUrl ? `/api/conversations/${id}/messages/${row.id}/attachment` : null,
            attachment_name: row.attachment_name || null,
            media_type: row.media_type,
            is_read: false,
            created_at: row.created_at,
          },
        },
        { status: 201 }
      );
    }

    // Verify user belongs to conversation
    const conv = await sql`
      SELECT id FROM conversations
      WHERE id = ${id} AND (client_id = ${userId} OR worker_id = ${userId})
    `;
    if (conv.length === 0) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid message details." }, { status: 400 });
    }
    const parsed = messageSchema.safeParse(rawBody);
    if (!parsed.success) return NextResponse.json({ error: "Invalid message details." }, { status: 400 });
    const body = parsed.data.body ?? undefined;
    const imageUrl = parsed.data.imageUrl ?? undefined;
    const mediaType = parsed.data.mediaType ?? undefined;

    if ((!body || !body.trim()) && !imageUrl) {
      return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
    }
    if (imageUrl && (!isTrustedUploadReference(imageUrl) || !isAuthenticatedCloudinaryUrl(imageUrl))) {
      return NextResponse.json({ error: "Message attachments must use private upload storage." }, { status: 400 });
    }

    // Contact info filter
    if (body) {
      const check = filterContactInfo(body);
      if (check.blocked) {
        return NextResponse.json({ error: check.reason }, { status: 400 });
      }
    }

    // Determine media type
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

    const rows = await sql`
      INSERT INTO messages (conversation_id, sender_id, body, image_url, media_type, is_read)
      VALUES (${id}, ${userId}, ${body || null}, ${imageUrl || null}, ${imageUrl ? finalMediaType : null}, FALSE)
      RETURNING id, sender_id, body, image_url, media_type, is_read, created_at
    `;

    return NextResponse.json({ message: rows[0] });
  } catch (err) {
    console.error("[MESSAGES_POST]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
