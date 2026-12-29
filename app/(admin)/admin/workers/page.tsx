import { sql } from "@/lib/db";
import { WorkersManagementClient } from "@/components/admin/WorkersManagementClient";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { hasCompleteWorkerIdentity, toWorkerDisplayStatus } from "@/lib/worker-verification";

export const dynamic = "force-dynamic";

export interface TopPerformerArtisan {
  id: string;
  name: string;
  specialty: string;
  district: string;
  avatar_url?: string | null;
  jobs: number;
  revenue: number;
  rating: number;
  rank: number;
}

export default async function WorkersPage() {
  const auth = await authorizeAdminPermissionPage("verification.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const verificationCapabilities = {
    canReview: hasAdminPermission(admin, "verification.review"),
    canApprove: hasAdminPermission(admin, "verification.approve"),
    canReject: hasAdminPermission(admin, "verification.reject"),
  };
  const canDeleteAccount = hasAdminPermission(admin, "admin_accounts.suspend");

  // Fetch all workers with users info and performance stats in parallel
  const [workersData, topArtisansRaw] = await Promise.all([
    sql`
      SELECT
        u.id AS "userId",
        COALESCE(wp.full_name, u.email, 'Unfinished Worker') AS "fullName",
        wp.skills,
        CASE
          WHEN wp.fayda_doc_url IS NOT NULL
           AND length(wp.fayda_doc_url) > 0
          THEN true
          ELSE false
        END AS "hasDocument",
        wp.experience_years AS "experienceYears",
        wp.district,
        wp.bio,
        wp.fin_last4 AS "finLast4",
        wp.verification_status AS "verificationStatus",
        COALESCE(wp.is_verified, false) AS "isVerified",
        COALESCE(wp.created_at, u.created_at) AS "createdAt",
        (wp.user_id IS NOT NULL) AS "hasProfile",
        COALESCE(nu."emailVerified", true) AS "emailVerified",
        u.email,
        u.phone,
        u.is_suspended AS "isSuspended",
        reminder.last_reminder_at AS "lastReminderAt",
        COALESCE(reminder.reminder_count, 0) AS "reminderCount"
      FROM users u
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      LEFT JOIN neon_auth.user nu ON nu.id = u.id
      LEFT JOIN LATERAL (
        SELECT MAX(created_at) AS last_reminder_at, COUNT(*)::int AS reminder_count
        FROM notifications n
        WHERE n.user_id = u.id
          AND n.type = 'identity_verification_required'
          AND n.link_href = '/worker/pending-verification'
      ) reminder ON true
      WHERE u.role = 'worker'
        AND u.email NOT LIKE 'archived-%@direskill.invalid'
      ORDER BY COALESCE(wp.created_at, u.created_at) DESC
    `,
    sql`
      SELECT 
        wp.id,
        wp.user_id,
        wp.full_name,
        wp.skills,
        wp.avatar_url,
        wp.district,
        COALESCE(AVG(r.score), 5.0)::numeric(2,1) AS avg_rating,
        COUNT(DISTINCT r.id)::int AS rating_count,
        COUNT(DISTINCT j.id)::int AS completed_jobs,
        COALESCE(SUM(p.amount), 0)::int AS total_earnings
      FROM worker_profiles wp
      LEFT JOIN ratings r ON r.rated_id = wp.user_id AND COALESCE(r.is_hidden, false) = false
      LEFT JOIN jobs j ON j.worker_id = wp.user_id
      LEFT JOIN payments p ON p.job_id = j.id AND p.status = 'released'
      GROUP BY wp.id, wp.user_id, wp.full_name, wp.skills, wp.avatar_url, wp.district
      ORDER BY avg_rating DESC, rating_count DESC, total_earnings DESC
      LIMIT 5
    `,
  ]);

  // Map to matching schema types
  const formattedWorkers = (workersData || []).map((w: any) => {
    const identityComplete = hasCompleteWorkerIdentity({
      documentRef: w.hasDocument ? "present" : "",
      finLast4: w.finLast4,
      finEncrypted: w.finLast4 ? "present" : "",
    });
    return {
      userId: w.userId,
      fullName: w.fullName,
      email: w.email,
      phone: w.phone,
      bio: w.bio,
      skills: w.skills,
      district: w.district,
      experienceYears: w.experienceYears,
      verificationStatus: toWorkerDisplayStatus(w.verificationStatus, w.isVerified, w.isSuspended, identityComplete),
      isVerified: Boolean(w.isVerified && identityComplete),
      isSuspended: w.isSuspended,
      identityComplete,
      hasDocument: w.hasDocument,
      hasProfile: Boolean(w.hasProfile),
      emailVerified: Boolean(w.emailVerified),
      lastReminderAt: w.lastReminderAt ? String(w.lastReminderAt) : null,
      reminderCount: Number(w.reminderCount || 0),
      createdAt: String(w.createdAt),
    };
  });

  const formattedTopPerformers: TopPerformerArtisan[] = (topArtisansRaw || []).map((wp: any, idx: number) => {
    const skillsList = Array.isArray(wp.skills)
      ? wp.skills.join(", ")
      : typeof wp.skills === "string"
      ? wp.skills
      : "Skilled Trades";
    const earnings = Number(wp.total_earnings || 0);
    const jobs = Number(wp.completed_jobs || 0);
    return {
      id: String(wp.user_id || idx),
      name: String(wp.full_name || "Artisan"),
      specialty: skillsList,
      district: String(wp.district || "Dire Dawa"),
      avatar_url: wp.avatar_url || null,
      jobs,
      revenue: earnings,
      rating: Number(wp.avg_rating || 5.0),
      rank: idx + 1,
    };
  });

  return (
    <WorkersManagementClient
      initialWorkers={formattedWorkers}
      topPerformers={formattedTopPerformers}
      verificationCapabilities={verificationCapabilities}
      canDeleteAccount={canDeleteAccount}
    />
  );
}
