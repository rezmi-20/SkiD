import type { AdminRole } from "@/lib/admin-authorization";

export const CHAT_ENABLED_ADMIN_ROLES = [
  "content_verification_admin",
  "dispute_payment_admin",
  "user_support_admin",
] as const;

export type ChatEnabledAdminRole = (typeof CHAT_ENABLED_ADMIN_ROLES)[number];

export const ADMIN_CHAT_ROLE_META: Record<
  ChatEnabledAdminRole,
  {
    displayName: string;
    teamBadge: string;
    defaultSubject: string;
  }
> = {
  content_verification_admin: {
    displayName: "DireSkill Verification Admin",
    teamBadge: "Verification & Content",
    defaultSubject: "Verification & Account Review",
  },
  dispute_payment_admin: {
    displayName: "DireSkill Payments & Disputes Admin",
    teamBadge: "Disputes & Payments",
    defaultSubject: "Dispute & Payment Support",
  },
  user_support_admin: {
    displayName: "DireSkill Support Admin",
    teamBadge: "User Support",
    defaultSubject: "DireSkill User Support",
  },
};

export function isChatEnabledAdminRole(role: unknown): role is ChatEnabledAdminRole {
  return (
    typeof role === "string" &&
    role !== "super_admin" &&
    (CHAT_ENABLED_ADMIN_ROLES as readonly string[]).includes(role)
  );
}

export function getAdminChatDisplayName(role: string | null | undefined): string {
  if (isChatEnabledAdminRole(role)) {
    return ADMIN_CHAT_ROLE_META[role].displayName;
  }
  return "DireSkill Admin";
}

export function getAdminChatTeamBadge(role: string | null | undefined): string {
  if (isChatEnabledAdminRole(role)) {
    return ADMIN_CHAT_ROLE_META[role].teamBadge;
  }
  return "DireSkill Operations";
}

export function canAdminRoleUseUserChat(role: AdminRole | string | null | undefined): boolean {
  return isChatEnabledAdminRole(role);
}
