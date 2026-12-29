import { sql } from "@/lib/db";
import { ClientsManagementClient } from "@/components/admin/ClientsManagementClient";
import { getClientIdentityColumns, toClientDisplayStatus } from "@/lib/client-verification";
import { maskFinLast4 } from "@/lib/fin-protection";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { evaluateClientApprovedConsistency } from "@/lib/client-verification-consistency";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const auth = await authorizeAdminPermissionPage("verification.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const columns = await getClientIdentityColumns();

  const clients = await sql.query(
    `SELECT
       u.id AS user_id,
       u.email,
       u.phone,
       u.is_suspended,
       u.created_at,
       cp.user_id AS profile_user_id,
       COALESCE(cp.full_name, u.email, 'Unknown client') AS full_name,
       COALESCE(cp.is_verified, false) AS is_verified,
       ${columns.has("verification_status") ? "cp.verification_status" : "NULL AS verification_status"},
       ${columns.has("fin_last4") ? "cp.fin_last4" : "NULL AS fin_last4"},
       ${columns.has("fayda_doc_url") ? `CASE
         WHEN cp.fayda_doc_url IS NOT NULL
          AND length(cp.fayda_doc_url) > 0
         THEN true
         ELSE false
       END AS has_document` : "false AS has_document"},
       ${columns.has("fayda_doc_url") ? "cp.fayda_doc_url" : "NULL AS fayda_doc_url"},
       ${columns.has("verified_at") ? "cp.verified_at" : "NULL AS verified_at"},
       va.decided_by,
       EXISTS (
         SELECT 1
         FROM verification_events ve
         WHERE ve.account_user_id = u.id
           AND ve.account_type = 'client'
           AND ve.new_status = 'approved'
       ) AS has_approved_history,
       reminder.last_reminder_at,
       COALESCE(reminder.reminder_count, 0) AS reminder_count,
       COALESCE(nu."emailVerified", true) AS email_verified
     FROM users u
     LEFT JOIN neon_auth.user nu ON nu.id = u.id
     LEFT JOIN client_profiles cp ON cp.user_id = u.id
     LEFT JOIN verification_attempts va
       ON va.account_user_id = u.id
       AND va.account_type = 'client'
       AND va.is_current = true
     LEFT JOIN LATERAL (
       SELECT MAX(created_at) AS last_reminder_at, COUNT(*) AS reminder_count
       FROM notifications n
       WHERE n.user_id = u.id
         AND n.type = 'identity_verification_required'
         AND n.link_href = '/client/profile/settings?verify=1'
     ) reminder ON true
     WHERE u.role = 'client'
       AND u.email NOT LIKE 'archived-%@direskill.invalid'
     ORDER BY COALESCE(cp.created_at, u.created_at) DESC`,
    [],
  );

  // Also surface abandoned / incomplete auth-only signups so admins can inspect & clean them up
  const orphanAuthClients = await sql`
    SELECT
      nu.id AS user_id,
      nu.email,
      COALESCE(nu.name, nu.email) AS full_name,
      nu."emailVerified" AS email_verified,
      nu."createdAt" AS created_at
    FROM neon_auth.user nu
    LEFT JOIN users u ON u.id = nu.id OR lower(u.email) = lower(nu.email)
    LEFT JOIN admin_employees ae ON lower(ae.work_email) = lower(nu.email)
    WHERE u.id IS NULL
      AND ae.id IS NULL
      AND nu.email NOT LIKE 'archived-%@direskill.invalid'
    ORDER BY nu."createdAt" DESC
  `;

  const formattedClients = (clients || []).map((client: any) => {
    const rawStatus = toClientDisplayStatus(client.verification_status, client.is_verified);
    const consistency = evaluateClientApprovedConsistency({
      status: rawStatus,
      finLast4: client.fin_last4,
      documentRef: client.fayda_doc_url,
      verifiedAt: client.verified_at,
      reviewerId: client.decided_by,
      hasApprovedHistory: client.has_approved_history,
    });
    const isInvalidApproved = rawStatus === "approved" && !consistency.isValidApproved;
    return {
      userId: client.user_id,
      fullName: client.full_name || "Unknown client",
      email: client.email,
      phone: client.phone,
      verificationStatus: isInvalidApproved ? "not_started" : rawStatus,
      isVerified: Boolean(client.is_verified) && !isInvalidApproved,
      isSuspended: Boolean(client.is_suspended),
      hasDocument: Boolean(client.has_document),
      maskedFin: maskFinLast4(client.fin_last4),
      hasProfile: Boolean(client.profile_user_id),
      emailVerified: Boolean(client.email_verified),
      isIncompleteAuth: false,
      createdAt: String(client.created_at),
      lastReminderAt: client.last_reminder_at ? String(client.last_reminder_at) : null,
      reminderCount: Number(client.reminder_count || 0),
      invalidApprovedReasons: consistency.missing,
    };
  });

  const formattedOrphans = (orphanAuthClients || []).map((o: any) => ({
    userId: String(o.user_id),
    fullName: String(o.full_name || o.email || "Incomplete Signup"),
    email: String(o.email),
    phone: null,
    verificationStatus: "not_started",
    isVerified: false,
    isSuspended: false,
    hasDocument: false,
    maskedFin: null,
    hasProfile: false,
    emailVerified: Boolean(o.email_verified),
    isIncompleteAuth: true,
    createdAt: String(o.created_at || new Date().toISOString()),
    lastReminderAt: null,
    reminderCount: 0,
    invalidApprovedReasons: [],
  }));

  return (
    <ClientsManagementClient
      initialClients={[...formattedOrphans, ...formattedClients]}
      canOpenDetails={hasAdminPermission(admin, "verification.read")}
      canReview={hasAdminPermission(admin, "verification.review")}
      canSendReminder={admin.role === "content_verification_admin" && hasAdminPermission(admin, "verification.review")}
      canSuspendAccount={hasAdminPermission(admin, "admin_accounts.suspend")}
      canReactivateAccount={hasAdminPermission(admin, "admin_accounts.reactivate")}
    />
  );
}
