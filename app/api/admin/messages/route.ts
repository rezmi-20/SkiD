import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import {
  getAdminChatDisplayName,
  getAdminChatTeamBadge,
  isChatEnabledAdminRole,
} from "@/lib/admin-chat";
import { sql } from "@/lib/db";
import { notifyUser } from "@/lib/notifications";
import { z } from "zod";

export const dynamic = "force-dynamic";

const startThreadSchema = z
  .object({
    userId: z.string().uuid(),
    subject: z.string().max(255).nullish(),
    body: z.string().max(5000).nullish(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminPrincipal();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json(
        { error: "Super Admins oversee governance only and cannot use direct user chat." },
        { status: 403 }
      );
    }

    const userQuery = (req.nextUrl.searchParams.get("userQuery") || "").trim();
    const includeUsers = req.nextUrl.searchParams.get("includeUsers") === "1";

    const threads = await sql`
      SELECT
        t.id,
        t.user_id,
        t.admin_role,
        t.assigned_admin_id,
        t.subject,
        t.status,
        t.last_message_at,
        t.created_at,
        COALESCE(cp.full_name, wp.full_name, u.email) AS user_name,
        u.email AS user_email,
        u.role AS user_role,
        COALESCE(cp.avatar_url, wp.avatar_url) AS user_avatar,
        last_msg.body AS last_body,
        last_msg.sender_type AS last_sender_type,
        last_msg.media_type AS last_media_type,
        (
          SELECT COUNT(*)::int
          FROM admin_user_messages aum_u
          WHERE aum_u.thread_id = t.id
            AND aum_u.sender_type = 'user'
            AND aum_u.is_read_by_admin = FALSE
        ) AS unread_count
      FROM admin_user_threads t
      JOIN users u ON u.id = t.user_id
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      LEFT JOIN LATERAL (
        SELECT aum.body, aum.sender_type, aum.media_type
        FROM admin_user_messages aum
        WHERE aum.thread_id = t.id
        ORDER BY aum.created_at DESC
        LIMIT 1
      ) last_msg ON true
      WHERE t.admin_role = ${admin.role}
      ORDER BY t.last_message_at DESC
    `;

    let candidateUsers: any[] = [];
    if (includeUsers || userQuery.length > 0) {
      const pattern = `%${userQuery}%`;
      candidateUsers = await sql`
        SELECT
          u.id,
          COALESCE(cp.full_name, wp.full_name, u.email) AS name,
          u.email,
          u.role,
          COALESCE(cp.avatar_url, wp.avatar_url) AS avatar_url
        FROM users u
        LEFT JOIN client_profiles cp ON cp.user_id = u.id
        LEFT JOIN worker_profiles wp ON wp.user_id = u.id
        WHERE u.role IN ('client', 'worker')
          AND u.is_suspended = FALSE
          AND (
            ${userQuery} = ''
            OR COALESCE(cp.full_name, wp.full_name, '') ILIKE ${pattern}
            OR COALESCE(u.email, '') ILIKE ${pattern}
          )
        ORDER BY u.created_at DESC
        LIMIT 25
      `;
    }

    return NextResponse.json({
      adminRole: admin.role,
      departmentLabel: getAdminChatDisplayName(admin.role),
      teamBadge: getAdminChatTeamBadge(admin.role),
      threads: threads.map((t: any) => ({
        ...t,
        unread_count: Number(t.unread_count || 0),
      })),
      candidateUsers,
    });
  } catch (error) {
    console.error("[ADMIN_MESSAGES_GET_ERROR]", error);
    return NextResponse.json({ error: "Failed to load admin user messages." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminPrincipal();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isChatEnabledAdminRole(admin.role)) {
      return NextResponse.json(
        { error: "Super Admins oversee governance only and cannot start user chats." },
        { status: 403 }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = startThreadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid chat request payload." }, { status: 400 });
    }

    const { userId } = parsed.data;
    const subject = parsed.data.subject?.trim() || getAdminChatDisplayName(admin.role);
    const initialBody = parsed.data.body?.trim() || "";

    const userRows = await sql`
      SELECT
        u.id,
        COALESCE(cp.full_name, wp.full_name, u.email) AS name,
        u.email,
        u.role
      FROM users u
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      WHERE u.id = ${userId}
        AND u.role IN ('client', 'worker')
      LIMIT 1
    `;
    const targetUser = userRows[0];
    if (!targetUser) {
      return NextResponse.json({ error: "Client or worker user not found." }, { status: 404 });
    }

    const threadRows = await sql`
      INSERT INTO admin_user_threads (
        user_id, admin_role, assigned_admin_id, subject, status, created_by_admin_id, last_message_at
      )
      VALUES (
        ${userId},
        ${admin.role},
        ${admin.id},
        ${subject},
        'open',
        ${admin.id},
        NOW()
      )
      ON CONFLICT (user_id, admin_role)
      DO UPDATE SET
        status = 'open',
        assigned_admin_id = COALESCE(admin_user_threads.assigned_admin_id, ${admin.id}),
        subject = COALESCE(NULLIF(${subject}, ''), admin_user_threads.subject),
        last_message_at = NOW()
      RETURNING *
    `;
    const thread = threadRows[0];

    if (initialBody) {
      const senderName = admin.fullName || getAdminChatDisplayName(admin.role);
      await sql`
        INSERT INTO admin_user_messages (
          thread_id, sender_type, sender_admin_id, sender_name, body, is_read_by_user, is_read_by_admin
        )
        VALUES (
          ${thread.id},
          'admin',
          ${admin.id},
          ${senderName},
          ${initialBody},
          FALSE,
          TRUE
        )
      `;
      await notifyUser(
        userId,
        getAdminChatDisplayName(admin.role),
        initialBody,
        `/${targetUser.role}/messages/adminchat-${thread.id}`
      );
    }

    revalidatePath("/admin/messages");
    revalidatePath("/client/messages");
    revalidatePath("/worker/messages");

    return NextResponse.json(
      {
        thread: {
          ...thread,
          user_name: targetUser.name,
          user_email: targetUser.email,
          user_role: targetUser.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[ADMIN_MESSAGES_POST_ERROR]", error);
    return NextResponse.json({ error: "Failed to start user chat." }, { status: 500 });
  }
}
