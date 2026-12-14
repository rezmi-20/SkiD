import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { z } from "zod";
import { getAdminChatDisplayName, getAdminChatTeamBadge } from "@/lib/admin-chat";

const conversationSchema = z.object({ workerId: z.string().uuid() }).strict();

// GET /api/conversations
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const userId = session.user.id;

    // Fetch conversations with the OTHER person's info
    const conversations = await sql`
      SELECT 
        c.id,
        c.created_at,
        CASE 
          WHEN c.client_id = ${userId} THEN c.worker_id
          ELSE c.client_id
        END as other_user_id,
        u.role as other_role,
        COALESCE(wp.full_name, cp.full_name, u.email) as other_name,
        CASE
          WHEN u.role = 'worker' THEN CASE
            WHEN EXISTS (
              SELECT 1 FROM jobs accepted_job
              WHERE accepted_job.worker_id = c.worker_id
                AND accepted_job.client_id = c.client_id
                AND accepted_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
            ) THEN wp.avatar_url ELSE NULL END
          ELSE CASE
            WHEN COALESCE(cp.is_verified, FALSE) = TRUE
              AND cp.verification_status = 'approved'
              AND EXISTS (
                SELECT 1 FROM jobs accepted_job
                WHERE accepted_job.worker_id = ${userId}
                  AND accepted_job.client_id = c.client_id
                  AND accepted_job.status IN ('accepted', 'active', 'in_progress', 'completion_requested', 'completed', 'payment_pending', 'paid', 'closed')
              ) THEN cp.avatar_url
            ELSE NULL
          END
        END as other_avatar,
        COALESCE(wp.is_verified, cp.is_verified, FALSE) as is_verified,
        wp.skills as other_skills,
        wp.bio as other_bio,
        wp.hourly_rate as other_hourly_rate,
        wp.district as other_district,
        wp.experience_years as other_experience_years,
        wp.availability as other_availability,
        (SELECT body FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_body,
        (SELECT image_url FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_image,
        (SELECT media_type FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_media_type,
        (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_at,
        (SELECT COUNT(*)::int FROM messages WHERE conversation_id = c.id AND (sender_id IS NULL OR sender_id != ${userId}) AND is_read = false) as unread
      FROM conversations c
      JOIN users u ON u.id = (CASE WHEN c.client_id = ${userId} THEN c.worker_id ELSE c.client_id END)
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      WHERE c.client_id = ${userId} OR c.worker_id = ${userId}
      ORDER BY last_at DESC NULLS LAST
    `;

    const [disputeRows, adminThreadRows] = await Promise.all([
      sql`
        SELECT
          d.id,
          d.title,
          d.status,
          d.created_at,
          d.updated_at,
          j.title AS job_title,
          last_msg.body AS last_body,
          last_msg.attachment_url AS last_attachment_url,
          last_msg.media_type AS last_media_type,
          last_msg.id AS last_message_id,
          COALESCE(last_msg.created_at, d.updated_at, d.created_at) AS last_at,
          (
            SELECT COUNT(*)::int
            FROM dispute_chat_messages dcm_u
            WHERE dcm_u.dispute_id = d.id
              AND dcm_u.party_role = CASE WHEN d.client_id = ${userId} THEN 'client' ELSE 'worker' END
              AND dcm_u.sender_type = 'admin'
              AND dcm_u.is_read_by_party = FALSE
          ) AS unread
        FROM disputes d
        JOIN jobs j ON j.id = d.job_id
        LEFT JOIN LATERAL (
          SELECT dcm.id, dcm.body, dcm.attachment_url, dcm.media_type, dcm.created_at
          FROM dispute_chat_messages dcm
          WHERE dcm.dispute_id = d.id
            AND dcm.party_role = CASE WHEN d.client_id = ${userId} THEN 'client' ELSE 'worker' END
          ORDER BY dcm.created_at DESC
          LIMIT 1
        ) last_msg ON true
        WHERE d.client_id = ${userId} OR d.worker_id = ${userId}
      `,
      sql`
        SELECT
          t.id,
          t.admin_role,
          t.subject,
          t.status,
          t.created_at,
          t.last_message_at,
          last_msg.id AS last_message_id,
          last_msg.body AS last_body,
          last_msg.attachment_url AS last_attachment_url,
          last_msg.media_type AS last_media_type,
          COALESCE(last_msg.created_at, t.last_message_at, t.created_at) AS last_at,
          (
            SELECT COUNT(*)::int
            FROM admin_user_messages aum_u
            WHERE aum_u.thread_id = t.id
              AND aum_u.sender_type = 'admin'
              AND aum_u.is_read_by_user = FALSE
          ) AS unread
        FROM admin_user_threads t
        LEFT JOIN LATERAL (
          SELECT aum.id, aum.body, aum.attachment_url, aum.media_type, aum.created_at
          FROM admin_user_messages aum
          WHERE aum.thread_id = t.id
          ORDER BY aum.created_at DESC
          LIMIT 1
        ) last_msg ON true
        WHERE t.user_id = ${userId}
          AND t.admin_role != 'super_admin'
      `,
    ]);

    const disputeConversations = disputeRows.map((d: any) => ({
      id: `dispute-${d.id}`,
      thread_kind: "dispute_admin",
      dispute_id: d.id,
      dispute_status: d.status,
      job_title: d.job_title,
      created_at: d.created_at,
      other_user_id: d.id,
      other_role: "admin",
      other_name: `DireSkill Dispute Admin (${d.job_title || d.title})`,
      other_avatar: null,
      is_verified: true,
      other_skills: [],
      other_bio: null,
      other_hourly_rate: null,
      other_district: "Confidential Dispute Mediation",
      other_experience_years: null,
      other_availability: "available",
      last_body: d.last_body || `Dispute: ${d.title}`,
      last_image:
        d.last_attachment_url && d.last_message_id
          ? `/api/conversations/dispute-${d.id}/messages/${d.last_message_id}/attachment`
          : null,
      last_media_type: d.last_media_type || null,
      last_at: d.last_at || d.created_at,
      unread: Number(d.unread || 0),
    }));

    const adminDirectConversations = adminThreadRows.map((t: any) => ({
      id: `adminchat-${t.id}`,
      thread_kind: "admin_direct",
      admin_role: t.admin_role,
      admin_thread_status: t.status,
      admin_subject: t.subject,
      created_at: t.created_at,
      other_user_id: t.id,
      other_role: "admin",
      other_name: getAdminChatDisplayName(t.admin_role),
      other_avatar: null,
      is_verified: true,
      other_skills: [],
      other_bio: null,
      other_hourly_rate: null,
      other_district: getAdminChatTeamBadge(t.admin_role),
      other_experience_years: null,
      other_availability: "available",
      last_body: t.last_body || t.subject || "Official DireSkill Administration Chat",
      last_image:
        t.last_attachment_url && t.last_message_id
          ? `/api/conversations/adminchat-${t.id}/messages/${t.last_message_id}/attachment`
          : null,
      last_media_type: t.last_media_type || null,
      last_at: t.last_at || t.created_at,
      unread: Number(t.unread || 0),
    }));

    const allConversations = [...conversations, ...disputeConversations, ...adminDirectConversations].sort(
      (a: any, b: any) => new Date(b.last_at || b.created_at).getTime() - new Date(a.last_at || a.created_at).getTime()
    );

    return NextResponse.json({ conversations: allConversations });
  } catch (err) {
    console.error("[CONVERSATIONS_GET]", err instanceof Error ? err.name : "UnknownError");
    return NextResponse.json({ error: "Unable to load conversations." }, { status: 500 });
  }
}

// POST /api/conversations
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (session.user.role !== "client") {
      return NextResponse.json({ error: "Only client accounts can start a worker conversation." }, { status: 403 });
    }

    const parsed = conversationSchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "A valid worker ID is required." }, { status: 400 });
    const { workerId } = parsed.data;

    const clientId = session.user.id;

    // Prevent chatting with self
    if (clientId === workerId) {
      return NextResponse.json({ error: "You cannot message yourself" }, { status: 400 });
    }

    const availableWorker = await sql`
      SELECT u.id
      FROM users u
      JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.id = ${workerId}
        AND u.role = 'worker'
        AND u.is_suspended = false
        AND wp.is_verified = true
        AND wp.verification_status = 'approved'
        AND wp.fayda_doc_url IS NOT NULL
        AND length(wp.fayda_doc_url) > 0
        AND wp.fin_last4 IS NOT NULL
        AND length(wp.fin_last4) = 4
        AND wp.fin_encrypted IS NOT NULL
        AND length(wp.fin_encrypted) > 0
      LIMIT 1
    `;
    if (availableWorker.length === 0) {
      return NextResponse.json({ error: "Worker not found or unavailable." }, { status: 404 });
    }

    // Check if conversation already exists
    const existing = await sql`
      SELECT id FROM conversations 
      WHERE (client_id = ${clientId} AND worker_id = ${workerId})
         OR (client_id = ${workerId} AND worker_id = ${clientId})
    `;

    if (existing.length > 0) {
      return NextResponse.json({ 
        conversation: existing[0],
        conversationId: existing[0].id 
      });
    }

    // Create new
    const rows = await sql`
      INSERT INTO conversations (client_id, worker_id)
      VALUES (${clientId}, ${workerId})
      RETURNING id
    `;

    return NextResponse.json({ 
      conversation: rows[0],
      conversationId: rows[0].id 
    });
  } catch (err) {
    console.error("[CONVERSATIONS_POST]", err instanceof Error ? err.name : "UnknownError");
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
