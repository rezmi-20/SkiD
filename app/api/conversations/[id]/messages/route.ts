import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { filterContactInfo } from "@/lib/filterContactInfo";
import { isTrustedUploadReference } from "@/lib/security";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import { z } from "zod";

const messageSchema = z.object({
  body: z.string().max(5000).nullish(),
  imageUrl: z.string().max(2048).nullish(),
  mediaType: z.enum(["image", "video", "audio", "file"]).nullish(),
}).strict();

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
