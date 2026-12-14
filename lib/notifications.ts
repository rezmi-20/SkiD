import { sql } from "@/lib/db";

export async function notifyUser(
  userId: string,
  title: string,
  body: string,
  linkHref: string,
  type = "admin_message"
) {
  await sql`
    INSERT INTO notifications (user_id, type, title, body, link_href)
    VALUES (${userId}, ${type}, ${title}, ${body}, ${linkHref})
  `.catch(() => undefined);
}
