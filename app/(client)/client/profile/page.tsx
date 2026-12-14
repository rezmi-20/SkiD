import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getProfileData } from "@/lib/actions/profile";
import ProfileContent from "@/components/ProfileContent";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ClientProfilePage() {
  const [session, profile] = await Promise.all([auth(), getProfileData()]);

  if (!session?.user?.id || !profile) {
    redirect("/login");
  }

  let activeContracts = 0;
  let inProgressJobs = 0;
  let totalSpent = 0;

  try {
    const [contractRows, activeJobRows, spentRows] = await Promise.all([
      sql`
        SELECT COUNT(*)::int AS count
        FROM contracts c
        JOIN jobs j ON j.id = c.job_id
        WHERE j.client_id = ${session.user.id}
          AND c.status IN ('DRAFT', 'READY_FOR_SIGNATURE', 'CLIENT_SIGNED', 'WORKER_SIGNED', 'ACTIVE')
      `,
      sql`
        SELECT COUNT(*)::int AS count
        FROM jobs
        WHERE client_id = ${session.user.id}
          AND status IN ('pending', 'accepted', 'active', 'in_progress', 'completion_requested')
      `,
      sql`
        SELECT COALESCE(SUM(p.amount), 0)::numeric AS total
        FROM payments p
        JOIN jobs j ON p.job_id = j.id
        WHERE j.client_id = ${session.user.id}
          AND p.status::text IN ('released', 'paid', 'completed')
      `,
    ]);
    activeContracts = Number(contractRows[0]?.count || 0);
    inProgressJobs = Number(activeJobRows[0]?.count || 0);
    totalSpent = Number(spentRows[0]?.total || 0);
  } catch (err) {
    console.warn("[CLIENT_PROFILE_STATS_ERROR]", err);
  }

  const name = profile.full_name || "";
  const email = profile.email || "client@direskilld.com";
  const initials = (name || "P").split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);

  const stats = [
    { label: "Active Contracts", value: String(activeContracts) },
    { label: "In Progress", value: String(inProgressJobs) },
    { label: "Total Spent", value: `${totalSpent.toLocaleString()} ETB` },
  ];

  const menuGroups = [
    {
      group: "Account",
      items: [
        {
          label: "Profile Settings",
          subtitle: "Edit your information & preferences",
          icon: "settings",
          link: "/client/profile/settings",
        },
      ],
    },
  ];

  return (
    <ProfileContent 
      user={{ 
        name, 
        email, 
        role: "client", 
        initials,
        avatarUrl: profile.avatar_url || "/default-avatar.svg",
        phone: profile.phone,
        gender: profile.gender,
        dateOfBirth: profile.date_of_birth ? new Date(profile.date_of_birth).toLocaleDateString() : undefined,
        district: profile.district,
        is_verified: Boolean(profile.is_verified && profile.has_fin),
        verificationStatus: profile.verification_status || "incomplete",
        maskedFin: profile.masked_fin || null
      }}
      stats={stats}
      menuGroups={menuGroups}
    />
  );
}

