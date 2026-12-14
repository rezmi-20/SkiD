import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getProfileData } from "@/lib/actions/profile";
import { redirect } from "next/navigation";
import WorkerProfileClient from "./WorkerProfileClient";

export const dynamic = "force-dynamic";

export default async function WorkerProfilePage() {
  const [session, profile] = await Promise.all([auth(), getProfileData()]);

  if (!session?.user?.id || !profile) {
    redirect("/login");
  }

  let activeContracts = 0;
  let inProgressJobs = 0;
  let completedJobs = 0;
  let totalEarned = 0;
  let avgRating = 0;
  let reviewCount = 0;

  try {
    const [contractRows, activeJobRows, completedJobRows, earnedRows, ratingRows] = await Promise.all([
      sql`
        SELECT COUNT(*)::int AS count
        FROM contracts c
        JOIN jobs j ON j.id = c.job_id
        WHERE j.worker_id = ${session.user.id}
          AND c.status IN ('DRAFT', 'READY_FOR_SIGNATURE', 'CLIENT_SIGNED', 'WORKER_SIGNED', 'ACTIVE')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM jobs
        WHERE worker_id = ${session.user.id}
          AND status IN ('accepted', 'active', 'in_progress', 'completion_requested')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM jobs
        WHERE worker_id = ${session.user.id}
          AND status IN ('completed', 'paid', 'closed')
      `,
      sql`
        SELECT COALESCE(SUM(p.net_amount), 0)::numeric AS total
        FROM payments p
        JOIN jobs j ON p.job_id = j.id
        WHERE j.worker_id = ${session.user.id}
          AND p.status::text IN ('released', 'paid', 'completed')
      `,
      sql`
        SELECT COALESCE(ROUND(AVG(score)::numeric, 1), 0) AS avg_score, COUNT(*)::int AS count
        FROM ratings
        WHERE rated_id = ${session.user.id}
          AND COALESCE(is_hidden, false) = false
      `,
    ]);
    activeContracts = Number(contractRows[0]?.count || 0);
    inProgressJobs = Number(activeJobRows[0]?.count || 0);
    completedJobs = Number(completedJobRows[0]?.count || 0);
    totalEarned = Number(earnedRows[0]?.total || 0);
    avgRating = Number(ratingRows[0]?.avg_score || 0);
    reviewCount = Number(ratingRows[0]?.count || 0);
  } catch (err) {
    console.warn("[WORKER_PROFILE_STATS_ERROR]", err);
  }

  return (
    <WorkerProfileClient
      profile={profile}
      liveStats={{
        activeContracts,
        inProgressJobs,
        completedJobs,
        totalEarned,
        avgRating,
        reviewCount,
      }}
    />
  );
}

