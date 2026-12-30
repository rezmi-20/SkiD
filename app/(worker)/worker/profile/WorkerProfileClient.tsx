"use client";

import { useState } from "react";
import { useLocation } from "@/context/LocationContext";
import { useLanguage } from "@/context/LanguageContext";
import ProfileContent from "@/components/ProfileContent";

interface WorkerLiveStats {
  activeContracts: number;
  inProgressJobs: number;
  completedJobs: number;
  totalEarned: number;
  avgRating: number;
  reviewCount: number;
}

export default function WorkerProfileClient({
  profile,
  liveStats,
}: {
  profile: any;
  liveStats?: WorkerLiveStats;
}) {
  const { refreshLocation, loading: locLoading } = useLocation();
  const { t } = useLanguage();
  const [justUpdated, setJustUpdated] = useState(false);

  const name = profile?.full_name || t("profile.fallback.pro");
  const email = profile?.email || "worker@direskilld.com";
  const initials = name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);

  const handleUpdateLocation = () => {
    refreshLocation();
    setJustUpdated(true);
    setTimeout(() => setJustUpdated(false), 3000);
  };

  const stats = [
    { label: t("profile.stats.gigs"), value: String(liveStats?.activeContracts ?? 0) },
    { label: t("clientDash.inProgress"), value: String(liveStats?.inProgressJobs ?? 0) },
    {
      label: t("profile.stats.rating"),
      value: liveStats && liveStats.reviewCount > 0 ? `★ ${liveStats.avgRating.toFixed(1)}` : "★ —",
    },
    { label: t("profile.stats.earnedEtb"), value: Number(liveStats?.totalEarned ?? 0).toLocaleString() },
  ];

  const menuGroups = [
    {
      group: t("profile.group.professional"),
      items: [
        {
          label: t("profile.menu.editProfile"),
          subtitle: t("profile.menu.editProfileDesc"),
          icon: "edit_square",
          link: "/worker/profile/settings",
        },
        {
          label: t("profile.menu.syncLocation"),
          subtitle: t("profile.menu.syncLocationDesc"),
          icon: "location_on",
          onClick: handleUpdateLocation,
          isLoading: locLoading,
          isSuccess: justUpdated,
        },
      ],
    },
  ];

  const skills = Array.isArray(profile?.skills) ? profile.skills : [];

  return (
    <ProfileContent 
      user={{ 
        name, 
        email, 
        role: "worker", 
        initials,
        avatarUrl: profile?.avatar_url || "/default-avatar.svg",
        phone: profile?.phone,
        gender: profile?.gender,
        dateOfBirth: profile?.date_of_birth ? new Date(profile.date_of_birth).toLocaleDateString() : undefined,
        district: profile?.district,
        is_verified: Boolean(profile?.is_verified && profile?.has_fin),
        verificationStatus: profile?.verification_status || "incomplete",
        maskedFin: profile?.masked_fin || null,
        bio: profile?.bio || null,
        hourlyRate: profile?.hourly_rate ?? null,
        availability: profile?.availability || "available",
        chapaConnected: Boolean(profile?.chapa_subaccount_id),
        chapaBankName: profile?.bank_name || null,
      }}
      stats={stats}
      menuGroups={menuGroups}
      skills={skills}
    />
  );
}
