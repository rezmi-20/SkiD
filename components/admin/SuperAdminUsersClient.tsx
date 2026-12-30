"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  ShieldCheck,
  UserX,
  UserCheck,
  UserCog,
  Trash2,
  Plus,
  X,
  Crown,
  AlertTriangle,
  Users,
  User,
  Copy,
  CheckCircle2,
  ShieldAlert,
  ArrowRight,
  Filter,
  Mail,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { sanitizeDigitsOnly, sanitizeTextOnlyInput } from "@/lib/input-validation";
import { SidebarWaveBackdrop } from "./SidebarWaveBackdrop";
import {
  setSuspendedStatus,
  setUserRole,
  deleteUser,
  updatePublicUserAccount,
  createPublicUserByAdmin,
} from "@/lib/actions/super-admin";
import {
  createAdminAccount,
  resetAdminEmployeePassword,
} from "@/lib/actions/admin-account";
import type { AdminRole } from "@/lib/admin-authorization";
import { useFeedback } from "@/components/ui/feedback";

type UserRole = "client" | "worker" | "admin";

interface UserRow {
  id: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isSuspended: boolean;
  emailVerified?: boolean | null;
  isIncompleteAuth?: boolean;
  authProviders?: string | null;
  workerIsVerified: boolean | null;
  workerVerificationStatus: string | null;
  clientIsVerified: boolean | null;
  clientVerificationStatus: string | null;
  createdAt: string;
  fullName: string | null;
  avatarUrl: string | null;
  adminRole?: string | null;
  adminStatus?: string | null;
  adminActivationRequired?: boolean | null;
  adminEmployeeId?: string | null;
  adminIdentityReference?: string | null;
  adminFullName?: string | null;
  adminCreatedByEmail?: string | null;
  adminCreatedAt?: string | null;
  pendingResetRequestedAt?: string | null;
  pendingResetReason?: string | null;
}

interface Props {
  initialUsers: UserRow[];
}

const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Administrator (Super)",
  content_verification_admin: "Verification & Content Admin",
  dispute_payment_admin: "Dispute & Payment Admin",
  user_support_admin: "Support Admin (Retired · AI Bot)",
};

const DEPARTMENT_OPTIONS = [
  "Verification and Content",
  "Dispute and Payments",
  "Operations",
  "Administration",
] as const;

type CreateAdminField =
  | "fullName"
  | "email"
  | "phone"
  | "adminRole"
  | "department"
  | "note"
  | "identityConfirmed";
type CreateAdminFieldErrors = Partial<Record<CreateAdminField, string>>;

// ─── SLIDE-OUT DRAWER: CREATE ADMIN ACCOUNT ──────────────────────────────────
function CreateAdminDrawer({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (user: UserRow) => void;
}) {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    email: "",
    phone: "",
    fullName: "",
    department: "Operations",
    adminRole: "content_verification_admin" as AdminRole,
    note: "",
    identityConfirmed: false,
  });
  const [temporaryCredentials, setTemporaryCredentials] = useState<null | {
    employeeId: string;
    password: string;
    identityReference: string;
    expiresAt: string;
    expiresIn: string;
    adminRole: AdminRole;
  }>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CreateAdminFieldErrors>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAndForget();
    };
    if (isOpen) window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const setField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key as CreateAdminField]) return current;
      const next = { ...current };
      delete next[key as CreateAdminField];
      return next;
    });
  };

  const validateForm = () => {
    const nextErrors: CreateAdminFieldErrors = {};
    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim().replace(/[\s-]/g, "");
    const note = form.note.trim();

    if (!fullName) nextErrors.fullName = "Full Name is required.";
    else if (fullName.length < 2 || fullName.length > 120)
      nextErrors.fullName = "Full Name must be between 2 and 120 characters.";

    if (!email) nextErrors.email = "Work Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      nextErrors.email = "Enter a valid work email.";

    if (phone && !/^\+251\d{9}$/.test(phone))
      nextErrors.phone = "Use Ethiopian format: +251912345678.";
    if (!form.adminRole || form.adminRole === "super_admin")
      nextErrors.adminRole = "Choose an allowed operational role.";
    if (!form.department.trim()) nextErrors.department = "Department is required.";
    if (note.length > 500) nextErrors.note = "Administrative Note must be 500 characters or fewer.";
    if (
      /\b(password|passcode|secret|token|fin|passport|national\s*id|staff\s*id|document\s*number)\b/i.test(
        note
      )
    ) {
      nextErrors.note =
        "Do not enter passwords, FIN, passport, national ID, or private identity details.";
    }
    if (!form.identityConfirmed)
      nextErrors.identityConfirmed = "Offline identity and work-email confirmation is required.";

    return nextErrors;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors = validateForm();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError("Please fix the highlighted fields before submitting.");
      return;
    }
    startTransition(async () => {
      const res = await createAdminAccount(form);
      if (res.success && res.user) {
        onCreated(res.user);
        setTemporaryCredentials(res.temporaryCredentials ?? null);
      } else {
        if ("fieldErrors" in res && res.fieldErrors) {
          setFieldErrors(res.fieldErrors as CreateAdminFieldErrors);
        }
        setError(res.error || "Failed to create administrator.");
      }
    });
  };

  const copyValue = async (label: string, value: string) => {
    try {
      if (document.hasFocus() && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("input");
        input.value = value;
        input.setAttribute("readonly", "true");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      setCopiedField(null);
    }
  };

  const closeAndForget = () => {
    setTemporaryCredentials(null);
    onClose();
  };

  const FieldError = ({ name }: { name: CreateAdminField }) =>
    fieldErrors[name] ? (
      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
        {fieldErrors[name]}
      </p>
    ) : null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-300"
        onClick={closeAndForget}
      />

      {/* Slide-out Sheet Panel from Right Side */}
      <div className="fixed inset-y-0 right-0 z-50 flex max-w-full pl-10">
        <div className="w-screen max-w-md sm:max-w-lg bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-300 ease-out">
          {/* Header */}
          <div className="shrink-0 px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t("adminExtra.users.createTitle")}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {t("adminExtra.users.createSub")}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeAndForget}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label={t("adminExtra.common.closeDrawer")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-4">
            {temporaryCredentials ? (
              /* Success State with Credentials */
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-amber-900 dark:text-amber-200">
                  <p className="text-xs font-bold uppercase tracking-wider">
                    {t("adminExtra.users.tempCredTitle")}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                    {t("adminExtra.users.tempCredSub")}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {t("adminExtra.users.empId")}
                    </p>
                    <div className="mt-1 flex items-center justify-between">
                      <p className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                        {temporaryCredentials.employeeId}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyValue("Employee ID", temporaryCredentials.employeeId)}
                        className="p-1 text-slate-400 hover:text-blue-600 transition"
                      >
                        {copiedField === "Employee ID" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {t("adminExtra.users.tempPass")}
                    </p>
                    <div className="mt-1 flex items-center justify-between">
                      <p className="font-mono font-bold text-slate-900 dark:text-white text-xs break-all">
                        {temporaryCredentials.password}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyValue("Password", temporaryCredentials.password)}
                        className="p-1 text-slate-400 hover:text-blue-600 transition"
                      >
                        {copiedField === "Password" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {t("adminExtra.users.roleDept")}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                      {ROLE_LABELS[temporaryCredentials.adminRole] || temporaryCredentials.adminRole}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={closeAndForget}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition shadow-sm mt-4"
                >
                  {t("adminExtra.common.done")}
                </button>
              </div>
            ) : (
              /* Create Form */
              <form id="create-admin-form" onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.fullNameReq")}
                    </label>
                    <input
                      type="text"
                      value={form.fullName}
                      onChange={(e) => setField("fullName", sanitizeTextOnlyInput(e.target.value, 120))}
                      placeholder={t("adminExtra.users.fullNamePh")}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 transition"
                    />
                    <FieldError name="fullName" />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.workEmailReq")}
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setField("email", e.target.value)}
                      placeholder={t("adminExtra.users.workEmailPh")}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 transition"
                    />
                    <FieldError name="email" />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.phoneEt")}
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={form.phone}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const cleaned = raw.startsWith("+")
                          ? `+${sanitizeDigitsOnly(raw, 12)}`
                          : sanitizeDigitsOnly(raw, 12);
                        setField("phone", cleaned);
                      }}
                      placeholder="+251912345678"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 transition"
                    />
                    <FieldError name="phone" />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.adminRoleReq")}
                    </label>
                    <select
                      value={form.adminRole}
                      onChange={(e) => setField("adminRole", e.target.value as AdminRole)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 transition"
                    >
                      <option value="content_verification_admin">
                        {t("adminExtra.users.roleContentVerif")}
                      </option>
                      <option value="dispute_payment_admin">
                        {t("adminExtra.users.roleDisputePay")}
                      </option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Platform support inquiries are handled automatically by the DireSkill Support Bot.
                    </p>
                    <FieldError name="adminRole" />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.deptReq")}
                    </label>
                    <select
                      value={form.department}
                      onChange={(e) => setField("department", e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 transition"
                    >
                      {DEPARTMENT_OPTIONS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    <FieldError name="department" />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t("adminExtra.users.noteOpt")}
                    </label>
                    <textarea
                      rows={2}
                      value={form.note}
                      onChange={(e) => setField("note", e.target.value)}
                      placeholder={t("adminExtra.users.notePh")}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-blue-500 transition resize-none"
                    />
                    <FieldError name="note" />
                  </div>

                  <div className="pt-1">
                    <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.identityConfirmed}
                        onChange={(e) => setField("identityConfirmed", e.target.checked)}
                        className="mt-0.5 rounded text-blue-600 focus:ring-0"
                      />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {t("adminExtra.users.identityConfirmText")}
                      </span>
                    </label>
                    <FieldError name="identityConfirmed" />
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Sticky Drawer Footer */}
          {!temporaryCredentials && (
            <div className="shrink-0 p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeAndForget}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
              >
                {t("adminExtra.common.cancel")}
              </button>
              <button
                type="submit"
                form="create-admin-form"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg shadow-sm transition active:scale-95 disabled:opacity-50"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{isPending ? t("adminExtra.users.creating") : t("adminExtra.users.createAdmin")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── ROLE BADGES ──────────────────────────────────────────────────────────────
function RoleBadge({ role }: { role: UserRole }) {
  const { t } = useLanguage();
  if (role === "admin") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
        <Crown className="w-3 h-3" />
        {t("admin.users.filter.admins")}
      </span>
    );
  }
  if (role === "worker") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
        <UserCog className="w-3 h-3" />
        {t("admin.users.filter.workers")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
      <User className="w-3 h-3" />
      {t("admin.users.filter.clients")}
    </span>
  );
}

// ─── MAIN USER MANAGEMENT CLIENT ──────────────────────────────────────────────
export function SuperAdminUsersClient({ initialUsers }: Props) {
  const { t } = useLanguage();
  const { toast } = useFeedback();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | "client" | "worker" | "admin">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "verified" | "pending" | "unverified" | "suspended">("all");
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [createUserForm, setCreateUserForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "client" as "client" | "worker",
  });
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [editUserForm, setEditUserForm] = useState({
    fullName: "",
    phone: "",
    role: "client" as "client" | "worker",
  });
  const [resetCredentials, setResetCredentials] = useState<null | {
    employeeId: string;
    workEmail?: string;
    password: string;
    expiresIn: string;
    emailDelivery?: {
      sent: boolean;
      recipient: string;
      provider: string;
      reason: string | null;
    } | null;
  }>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const matchesUserStatus = (u: UserRow, filter: typeof statusFilter) => {
    if (filter === "all") return true;
    if (filter === "unverified") return Boolean(u.isIncompleteAuth || u.emailVerified === false);
    if (filter === "suspended") return Boolean(u.isSuspended);
    if (u.isSuspended) return false;
    if (u.isIncompleteAuth || u.emailVerified === false) {
      return filter === "pending";
    }
    if (filter === "verified") {
      if (u.role === "worker") return Boolean(u.workerIsVerified);
      if (u.role === "client") return Boolean(u.clientIsVerified);
      return !u.adminActivationRequired;
    }
    // pending (includes pending KYC / not started / activation required / incomplete auth)
    if (u.role === "worker") return !u.workerIsVerified;
    if (u.role === "client") return !u.clientIsVerified;
    return Boolean(u.adminActivationRequired);
  };

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchesSearch =
      u.email.toLowerCase().includes(q) ||
      (u.fullName?.toLowerCase().includes(q) ?? false) ||
      (u.phone?.includes(q) ?? false) ||
      (u.adminEmployeeId?.toLowerCase().includes(q) ?? false);
    const matchesTab = tab === "all" || u.role === tab;
    const matchesStatus = matchesUserStatus(u, statusFilter);
    return matchesSearch && matchesTab && matchesStatus;
  });

  const roleScopedUsers = users.filter((u) => tab === "all" || u.role === tab);
  const statusCounts = {
    all: roleScopedUsers.length,
    verified: roleScopedUsers.filter((u) => matchesUserStatus(u, "verified")).length,
    pending: roleScopedUsers.filter((u) => matchesUserStatus(u, "pending")).length,
    unverified: roleScopedUsers.filter((u) => matchesUserStatus(u, "unverified")).length,
    suspended: roleScopedUsers.filter((u) => matchesUserStatus(u, "suspended")).length,
  };

  const counts = {
    all: users.length,
    client: users.filter((u) => u.role === "client").length,
    worker: users.filter((u) => u.role === "worker").length,
    admin: users.filter((u) => u.role === "admin").length,
  };

  const handleSuspend = (userId: string, current: boolean) => {
    startTransition(async () => {
      const res = await setSuspendedStatus(userId, !current);
      if (res.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, isSuspended: !current } : u))
        );
        toast.success(!current ? t("adminExtra.users.suspendedToast") : t("adminExtra.users.unsuspendedToast"));
      } else toast.error(res.error || t("adminExtra.users.suspendFailToast"));
    });
  };

  const handleDelete = (userId: string) => {
    startTransition(async () => {
      const res = await deleteUser(userId);
      if (res.success) {
        setUsers((prev) => prev.filter((u) => u.id !== userId));
        setConfirmDelete(null);
        toast.success(t("adminExtra.users.deletedToast"));
      } else toast.error(res.error || t("adminExtra.users.deleteFailToast"));
    });
  };

  const handleCreatePublicUser = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createPublicUserByAdmin(createUserForm);
      if (res.success && res.user) {
        setUsers((prev) => [res.user as UserRow, ...prev]);
        setShowCreateUserModal(false);
        setCreateUserForm({ fullName: "", email: "", phone: "", password: "", role: "client" });
        toast.success("User account created successfully.");
      } else {
        toast.error(res.error || "Failed to create user account.");
      }
    });
  };

  const openEditUser = (u: UserRow) => {
    setEditingUser(u);
    setEditUserForm({
      fullName: u.fullName || "",
      phone: u.phone || "",
      role: u.role === "worker" ? "worker" : "client",
    });
  };

  const handleUpdatePublicUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    startTransition(async () => {
      const res = await updatePublicUserAccount(editingUser.id, editUserForm);
      if (res.success && res.user) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === editingUser.id
              ? {
                  ...u,
                  fullName: res.user!.fullName ?? u.fullName,
                  phone: res.user!.phone,
                  role: res.user!.role,
                }
              : u,
          ),
        );
        setEditingUser(null);
        toast.success("User updated successfully.");
      } else {
        toast.error(res.error || "Failed to update user.");
      }
    });
  };

  const handleResetPassword = (userId: string) => {
    startTransition(async () => {
      const res = await resetAdminEmployeePassword(userId);
      if (res.success && res.temporaryCredentials) {
        setResetCredentials({
          ...res.temporaryCredentials,
          emailDelivery: res.emailDelivery ?? null,
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  adminStatus: "activation_required",
                  adminActivationRequired: true,
                  pendingResetRequestedAt: null,
                  pendingResetReason: null,
                }
              : u
          )
        );
        toast.success(
          res.emailDelivery?.sent
            ? `One-time password generated & emailed to ${res.emailDelivery.recipient}.`
            : t("adminExtra.users.resetCredsToast"),
        );
      } else toast.error(res.error || t("adminExtra.users.resetCredsFail"));
    });
  };

  const pendingResetAdmins = users.filter(
    (u) => u.role === "admin" && u.adminRole !== "super_admin" && Boolean(u.pendingResetRequestedAt),
  );

  return (
    <>
      {/* ── Slide-Out Drawer for Creating Admin (Right Side) ── */}
      <CreateAdminDrawer
        isOpen={showCreateDrawer}
        onClose={() => setShowCreateDrawer(false)}
        onCreated={(newUser) => setUsers((prev) => [newUser, ...prev])}
      />

      {/* ── Create Public User Modal (Client / Worker) ── */}
      {showCreateUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-xl w-full max-w-md shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground text-sm">Create Client / Worker Account</h3>
              <button
                type="button"
                onClick={() => setShowCreateUserModal(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePublicUser} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Account Role</label>
                <select
                  value={createUserForm.role}
                  onChange={(e) => setCreateUserForm((f) => ({ ...f, role: e.target.value as "client" | "worker" }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                >
                  <option value="client">Client</option>
                  <option value="worker">Worker</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Full Name</label>
                <input
                  type="text"
                  required
                  value={createUserForm.fullName}
                  onChange={(e) => setCreateUserForm((f) => ({ ...f, fullName: sanitizeTextOnlyInput(e.target.value, 120) }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Email</label>
                <input
                  type="email"
                  required
                  value={createUserForm.email}
                  onChange={(e) => setCreateUserForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Phone (9 digits, e.g. 911223344)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={createUserForm.phone}
                  onChange={(e) => setCreateUserForm((f) => ({ ...f, phone: sanitizeDigitsOnly(e.target.value, 10) }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Initial Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={createUserForm.password}
                  onChange={(e) => setCreateUserForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="flex-1 py-2 text-xs font-semibold text-muted-foreground bg-secondary rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex-1 py-2 text-xs font-bold bg-accent text-accent-foreground rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isPending ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit Public User Modal ── */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-xl w-full max-w-md shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground text-sm">Edit User Account</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground font-mono truncate">{editingUser.email}</p>
            <form onSubmit={handleUpdatePublicUser} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Full Name</label>
                <input
                  type="text"
                  required
                  value={editUserForm.fullName}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, fullName: sanitizeTextOnlyInput(e.target.value, 120) }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Phone</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editUserForm.phone}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, phone: sanitizeDigitsOnly(e.target.value, 10) }))}
                  placeholder="911223344"
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Account Role</label>
                <select
                  value={editUserForm.role}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, role: e.target.value as "client" | "worker" }))}
                  className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-foreground"
                >
                  <option value="client">Client</option>
                  <option value="worker">Worker</option>
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="flex-1 py-2 text-xs font-semibold text-muted-foreground bg-secondary rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex-1 py-2 text-xs font-bold bg-accent text-accent-foreground rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ── */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-sm shadow-xl p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-rose-50 dark:bg-rose-950/50 text-rose-600 rounded-lg">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                {t("adminExtra.users.deleteAccountTitle")}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t("adminExtra.users.deleteAccountDesc")}
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 transition"
              >
                {t("adminExtra.common.cancel")}
              </button>
              <button
                onClick={() => handleDelete(confirmDelete)}
                disabled={isPending}
                className="flex-1 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition disabled:opacity-50"
              >
                {isPending ? t("adminExtra.common.deleting") : t("admin.users.deleteForever")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reset Password Modal ── */}
      {resetCredentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserCog className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                One-Time Password Issued
              </h3>
            </div>
            {resetCredentials.emailDelivery?.sent ? (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <Mail className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>
                  Emailed automatically to <strong>{resetCredentials.emailDelivery.recipient}</strong> ({resetCredentials.emailDelivery.provider}). After signing in with this one-time password, the admin must set a new password and log in again.
                </span>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  {resetCredentials.emailDelivery?.reason || "Automatic email delivery is unavailable."} Share this one-time password securely with{" "}
                  <strong>{resetCredentials.emailDelivery?.recipient || resetCredentials.employeeId}</strong>. They must change it on first login and sign in again.
                </span>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              One-time password for {resetCredentials.employeeId} (expires in {resetCredentials.expiresIn}):
            </p>
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
              <p className="font-mono font-bold text-slate-900 dark:text-white text-sm break-all">
                {resetCredentials.password}
              </p>
            </div>
            <button
              onClick={() => setResetCredentials(null)}
              className="w-full py-2 bg-blue-600 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          CLEAN PAGE LAYOUT (STRICTLY FOLLOWING deals.tsx & customers.tsx)
         ════════════════════════════════════════════════════════════════════ */}
      <div className="w-full space-y-6 pb-24">
        {/* ── 1. Flush Page Header (Clean deals.tsx style: No dots, no uppercase pill badges) ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {t("admin.users.title")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {t("admin.users.desc")}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowCreateUserModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-secondary hover:bg-secondary/80 text-foreground border border-border text-xs font-bold rounded-lg transition active:scale-95 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create User</span>
            </button>
            <button
              onClick={() => setShowCreateDrawer(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-accent hover:bg-accent/90 text-accent-foreground text-xs font-bold rounded-lg shadow-xs transition active:scale-95 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t("admin.users.createAdmin")}</span>
            </button>
          </div>
        </div>

        {/* ── Pending Admin Password Reset Requests Banner ── */}
        {pendingResetAdmins.length > 0 && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <Mail className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Admin Password Reset Requests ({pendingResetAdmins.length})
                </span>
              </div>
              <span className="text-[11px] text-amber-700 dark:text-amber-300">
                Resets generate and email a one-time password
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {pendingResetAdmins.map((u) => (
                <div
                  key={`reset-${u.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 dark:border-amber-800/50 bg-card px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-foreground truncate">
                      {u.fullName || u.email} ({u.adminEmployeeId})
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {u.email}
                      {u.pendingResetReason ? ` • "${u.pendingResetReason}"` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleResetPassword(u.id)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    Reset & Email OTP
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 2. KPI Summary Cards (customers.tsx & deals.tsx pattern) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="relative overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs">
            <SidebarWaveBackdrop variant="admin" className="h-20 opacity-40 dark:opacity-22" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.users.kpi.total")}</p>
                <p className="text-2xl font-bold tracking-tight text-foreground font-mono mt-1">{counts.all}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground">
                <Users className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs">
            <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.users.kpi.clients")}</p>
                <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-mono mt-1">{counts.client}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <User className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs">
            <SidebarWaveBackdrop variant="admin" className="h-20 opacity-40 dark:opacity-22" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.users.kpi.workers")}</p>
                <p className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400 font-mono mt-1">{counts.worker}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <UserCog className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-border bg-card p-4 shadow-xs">
            <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.users.kpi.admins")}</p>
                <p className="text-2xl font-bold tracking-tight text-purple-600 dark:text-purple-400 font-mono mt-1">{counts.admin}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <Crown className="w-4 h-4" />
              </div>
            </div>
          </div>
        </div>

        {/* ── 3. Floating Search & Filters (OUTSIDE table container - strictly matching deals.tsx) ── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={t("admin.users.searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-72 h-9 pl-9 pr-8 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-accent transition-all duration-200"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: "all", label: t("admin.users.filter.all"), count: counts.all },
                { id: "client", label: t("admin.users.filter.clients"), count: counts.client },
                { id: "worker", label: t("admin.users.filter.workers"), count: counts.worker },
                { id: "admin", label: t("admin.users.filter.admins"), count: counts.admin },
              ].map((filterTab) => {
                const isSelected = tab === filterTab.id;
                return (
                  <button
                    key={filterTab.id}
                    onClick={() => setTab(filterTab.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? "bg-accent text-accent-foreground font-semibold"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>{filterTab.label}</span>
                    <span className="text-[10px] opacity-75 font-mono">({filterTab.count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "all", label: "All Status", count: statusCounts.all },
                { id: "verified", label: "Approved", count: statusCounts.verified },
                { id: "pending", label: "Pending", count: statusCounts.pending },
                { id: "unverified", label: "Incomplete / Unverified", count: statusCounts.unverified },
                { id: "suspended", label: "Suspended", count: statusCounts.suspended },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id as typeof statusFilter)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 flex items-center gap-1.5 cursor-pointer ${
                    statusFilter === chip.id
                      ? "bg-accent text-accent-foreground font-semibold"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className="text-[10px] opacity-75 font-mono">({chip.count})</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── 4. Standalone Table Card (Clean Isolated Container) ── */}
        <div className="bg-card border border-border rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500 shadow-xs">
          {filtered.length === 0 ? (
            <div className="relative overflow-hidden py-16 text-center px-4">
              <SidebarWaveBackdrop variant="brand" className="h-28 opacity-50 dark:opacity-28" />
              <div className="relative z-10">
                <Users className="w-10 h-10 text-muted-foreground/50 mx-auto mb-2" />
                <p className="text-xs font-semibold text-foreground">
                  {t("admin.users.noUsers")}
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    <th className="px-4 py-3">{t("admin.users.table.user")}</th>
                    <th className="px-4 py-3">{t("admin.users.table.role")}</th>
                    <th className="px-4 py-3">{t("admin.users.table.status")}</th>
                    <th className="px-4 py-3">{t("admin.users.table.joined")}</th>
                    <th className="px-4 py-3 text-right">{t("admin.users.table.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((u) => {
                    const initials = (u.fullName ?? u.email).substring(0, 2).toUpperCase();
                    const isSuspended = u.isSuspended;
                    const isActivationReq = u.adminActivationRequired;

                    return (
                      <tr
                        key={u.id}
                        className="hover:bg-secondary/30 transition-colors"
                      >
                        {/* Name / Contact */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-secondary text-foreground font-bold text-xs flex items-center justify-center shrink-0 border border-border">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-foreground truncate leading-tight">
                                {u.fullName || <span className="text-muted-foreground italic">{t("adminExtra.common.unassigned")}</span>}
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {u.email}
                              </p>
                              {u.phone && (
                                <p className="text-[10px] text-muted-foreground font-mono">
                                  {u.phone}
                                </p>
                              )}
                              {u.role === "admin" && (
                                <p className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 mt-0.5">
                                  {u.adminEmployeeId || "Pending ID"} • {u.adminRole?.replaceAll("_", " ")}
                                </p>
                              )}
                              {u.role === "admin" && u.pendingResetRequestedAt && (
                                <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                                  <Mail className="w-2.5 h-2.5" />
                                  Reset Requested
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Role */}
                        <td className="px-4 py-3">
                          {u.isIncompleteAuth ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Incomplete Auth
                            </span>
                          ) : (
                            <RoleBadge role={u.role} />
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                isSuspended
                                  ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                                  : u.isIncompleteAuth || u.emailVerified === false || isActivationReq
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isSuspended
                                    ? "bg-rose-500"
                                    : u.isIncompleteAuth || u.emailVerified === false || isActivationReq
                                    ? "bg-amber-500"
                                    : "bg-emerald-500"
                                }`}
                              />
                              {isSuspended
                                ? t("admin.users.status.suspended")
                                : u.isIncompleteAuth
                                ? `Incomplete (${u.authProviders || "auth"})`
                                : u.emailVerified === false
                                ? "Email Unverified"
                                : isActivationReq
                                ? t("admin.users.status.pending")
                                : t("admin.users.status.active")}
                            </span>

                            {u.isIncompleteAuth ? (
                              <p className="text-[10px] text-muted-foreground">
                                • No DireSkill profile created yet
                              </p>
                            ) : (
                              <>
                                {u.role === "worker" && (
                                  <p className="text-[10px] text-muted-foreground">
                                    {u.workerIsVerified ? "✓ Verified Worker" : "• Pending Verification"}
                                  </p>
                                )}
                                {u.role === "client" && (
                                  <p className="text-[10px] text-muted-foreground">
                                    {u.clientIsVerified
                                      ? "✓ Verified Client"
                                      : u.clientVerificationStatus === "pending"
                                        ? "• Pending KYC"
                                        : u.clientVerificationStatus === "resubmission_requested"
                                          ? "• Resubmit KYC"
                                          : "• Not Verified"}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </td>

                        {/* Joined Date */}
                        <td className="px-4 py-3 text-muted-foreground font-mono text-[11px]">
                          <span>
                            {new Date(u.createdAt).toLocaleDateString(undefined, {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                          {u.role === "admin" && u.adminCreatedByEmail && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              by {u.adminCreatedByEmail}
                            </p>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Edit Public User */}
                            {u.role !== "admin" && !u.isIncompleteAuth && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => openEditUser(u)}
                                className="text-[11px] px-2.5 py-1 rounded-lg font-semibold border bg-secondary text-foreground border-border hover:bg-secondary/80 transition cursor-pointer"
                              >
                                Edit
                              </button>
                            )}

                            {/* Suspend / Unsuspend */}
                            {!u.isIncompleteAuth && (
                              <button
                                disabled={isPending}
                                onClick={() => handleSuspend(u.id, u.isSuspended)}
                                className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                                  u.isSuspended
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                                    : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                                }`}
                              >
                                {u.isSuspended ? t("admin.users.action.reactivate") : t("admin.users.action.suspend")}
                              </button>
                            )}

                            {/* Client Fayda link */}
                            {u.role === "client" && !u.isIncompleteAuth && (
                              <Link
                                href={`/admin/clients/${u.id}/verify`}
                                className="text-[11px] px-2.5 py-1 rounded-lg font-semibold border bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30 hover:bg-sky-500/20 transition"
                              >
                                Review Fayda
                              </Link>
                            )}

                            {/* Reset Password */}
                            {u.role === "admin" && u.adminRole !== "super_admin" && (
                              <button
                                disabled={isPending}
                                onClick={() => handleResetPassword(u.id)}
                                className="text-[11px] px-2.5 py-1 rounded-lg font-semibold border bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/20 transition cursor-pointer"
                              >
                                {t("admin.users.action.resetPassword")}
                              </button>
                            )}

                            {/* Delete */}
                            <button
                              disabled={isPending}
                              onClick={() => setConfirmDelete(u.id)}
                              className="text-[11px] px-2.5 py-1 rounded-lg font-semibold border bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20 transition cursor-pointer"
                            >
                              {t("admin.users.action.delete")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Table Footer */}
          <div className="px-4 py-3 border-t border-border bg-secondary/20 text-[11px] text-muted-foreground flex items-center justify-between">
            <span>
              Showing {filtered.length} of {users.length} accounts
            </span>
            {search && (
              <button
                onClick={() => setSearch("")}
                className="text-accent hover:underline font-semibold cursor-pointer"
              >
                Clear filter
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
