import { clearAdminSession, getAdminSessionFromCookies } from "@/lib/admin-session";
import { sql } from "@/lib/db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const session = await getAdminSessionFromCookies();
    if (session?.adminId) {
      await sql`
        UPDATE admin_employees
        SET session_version = COALESCE(session_version, 0) + 1,
            updated_at = NOW()
        WHERE id = ${session.adminId}
      `.catch(() => undefined);
    }
  } finally {
    await clearAdminSession();
  }
  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate, private" } }
  );
}
