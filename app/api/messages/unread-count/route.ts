import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";

// GET /api/messages/unread-count
// Returns total count of unread messages across all active conversations for the current user
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ count: 0 });
    }

    const userId = session.user.id;

    const [peerRows, disputeRows, adminRows] = await Promise.all([
      sql`
        SELECT COUNT(*)::int AS count
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.client_id = ${userId} OR c.worker_id = ${userId})
          AND (m.sender_id IS NULL OR m.sender_id != ${userId})
          AND m.is_read = FALSE
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM dispute_chat_messages dcm
        JOIN disputes d ON d.id = dcm.dispute_id
        WHERE dcm.sender_type = 'admin'
          AND dcm.is_read_by_party = FALSE
          AND (
            (dcm.party_role = 'client' AND d.client_id = ${userId})
            OR (dcm.party_role = 'worker' AND d.worker_id = ${userId})
          )
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM admin_user_messages aum
        JOIN admin_user_threads t ON t.id = aum.thread_id
        WHERE aum.sender_type = 'admin'
          AND aum.is_read_by_user = FALSE
          AND t.user_id = ${userId}
          AND t.admin_role != 'super_admin'
      `,
    ]);

    const count =
      Number(peerRows[0]?.count || 0) +
      Number(disputeRows[0]?.count || 0) +
      Number(adminRows[0]?.count || 0);
    return NextResponse.json({ count }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[MESSAGES_UNREAD_COUNT]", err);
    return NextResponse.json({ count: 0 });
  }
}
