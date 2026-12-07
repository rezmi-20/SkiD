"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

interface SidebarWaveBackdropProps {
  className?: string;
  variant?: "admin" | "brand";
}

export function SidebarWaveBackdrop({
  className,
  variant = "admin",
}: SidebarWaveBackdropProps) {
  const uid = useId().replace(/:/g, "");
  const gradAId = `direWaveGradA-${uid}`;
  const gradBId = `direWaveGradB-${uid}`;

  const primaryStop =
    variant === "brand" ? "#45BA50" : "var(--admin-accent, #0066CC)";
  const secondaryStop =
    variant === "brand" ? "var(--admin-accent, #0066CC)" : "#45BA50";

  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn(
        "pointer-events-none select-none absolute bottom-0 left-0 w-full h-40 opacity-85 dark:opacity-55",
        className
      )}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient
          id={gradAId}
          x1="0"
          y1="20"
          x2="220"
          y2="160"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={primaryStop} stopOpacity="0.26" />
          <stop offset="55%" stopColor={secondaryStop} stopOpacity="0.14" />
          <stop offset="100%" stopColor={primaryStop} stopOpacity="0.03" />
        </linearGradient>
        <linearGradient
          id={gradBId}
          x1="20"
          y1="50"
          x2="210"
          y2="160"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={primaryStop} stopOpacity="0.38" />
          <stop offset="65%" stopColor={secondaryStop} stopOpacity="0.14" />
          <stop offset="100%" stopColor={primaryStop} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M-15 88C28 52 72 114 128 54C166 14 214 38 250 74V165H-15V88Z"
        fill={`url(#${gradAId})`}
      />
      <path
        d="M-10 105C42 74 68 142 136 96C180 66 218 82 250 112V165H-10V105Z"
        fill={`url(#${gradBId})`}
      />
      <path
        d="M-10 92C34 58 76 122 134 68C176 28 214 54 248 84"
        stroke={primaryStop}
        strokeOpacity="0.32"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function AdminPortraitAvatar({
  size = 36,
  alt = "Admin portrait",
}: {
  size?: number;
  alt?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const bgId = `direAdminBg-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={alt}
      className="rounded-full shrink-0 border border-border bg-secondary"
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="0"
          y1="0"
          x2="48"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="24" fill={`url(#${bgId})`} />
      {/* Shoulders with subtle emerald collar */}
      <path d="M8 48C9.5 39.5 15.5 35 24 35C32.5 35 38.5 39.5 40 48H8Z" fill="#1E293B" />
      <path d="M19 35.5L24 41L29 35.5H19Z" fill="#45BA50" />
      {/* Neck */}
      <rect x="20.5" y="29" width="7" height="7" rx="3" fill="#94A3B8" />
      {/* Hair back */}
      <path
        d="M14.5 21.5C13.5 15 17 9.5 24 9.5C31 9.5 34.5 15 33.5 21.5C32.5 26 29.5 29 24 29C18.5 29 15.5 26 14.5 21.5Z"
        fill="#0F172A"
      />
      {/* Face */}
      <ellipse cx="24" cy="22.5" rx="7.2" ry="8.4" fill="#E2E8F0" />
      {/* Textured hair top */}
      <path
        d="M15.8 19.5C16.2 13.5 19.8 10.5 24.5 10.5C29 10.5 32 13.8 32.3 18.8C30.2 16.5 27.6 15.2 24 15.5C20.5 15.8 17.8 17.2 15.8 19.5Z"
        fill="#0F172A"
      />
      {/* Jawline */}
      <path
        d="M17.2 24.2C17.8 28.4 20.5 31 24 31C27.5 31 30.2 28.4 30.8 24.2C29.4 26.2 27.1 27.3 24 27.3C20.9 27.3 18.6 26.2 17.2 24.2Z"
        fill="#334155"
      />
      {/* Eyes */}
      <circle cx="21.2" cy="21.5" r="1.05" fill="#0F172A" />
      <circle cx="26.8" cy="21.5" r="1.05" fill="#0F172A" />
      {/* Subtle smile */}
      <path
        d="M21.8 25.4C22.6 26.1 25.4 26.1 26.2 25.4"
        stroke="#0F172A"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
