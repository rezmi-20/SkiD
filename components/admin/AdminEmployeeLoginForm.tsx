"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HumanVerificationField, type HumanVerificationHandle, type HumanVerificationState } from "@/components/security/HumanVerificationField";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  RiShieldCheckFill,
  RiEyeLine,
  RiEyeOffLine,
  RiAlertLine,
  RiShieldUserLine,
  RiScales3Line,
  RiCustomerService2Line,
  RiCheckboxCircleFill,
  RiMailSendLine,
  RiCloseLine,
} from "@remixicon/react";
import { loginAdminEmployee, requestAdminPasswordReset } from "@/lib/actions/admin-account";
import { sanitizeTextOnlyInput } from "@/lib/input-validation";
import { ADMIN_TAB_SESSION_KEY } from "@/components/admin/AdminTabSessionGuard";
import DireSkillLogo from "@/components/shell/DireSkillLogo";
import { useLanguage } from "@/context/LanguageContext";

/* ── Quick Autofill Profiles for Stress-Free Administrative Verification ── */
const ADMIN_TEST_PROFILES = [
  {
    roleKey: "super_admin",
    badgeLabel: "Super Admin",
    employeeId: "OWN-0001",
    email: "remedanseid00@gmail.com",
    title: "Sole System Super Admin",
    icon: RiShieldCheckFill,
  },
  {
    roleKey: "content_verification_admin",
    badgeLabel: "Verification",
    employeeId: "VER-0558",
    email: "remedanseid558@gmail.com",
    title: "KYC & Identity Clearance",
    icon: RiShieldUserLine,
  },
  {
    roleKey: "dispute_payment_admin",
    badgeLabel: "Disputes Desk",
    employeeId: "DSP-0002",
    email: "seidremedan2@gmail.com",
    title: "Arbitration & Payments",
    icon: RiScales3Line,
  },
  {
    roleKey: "user_support_admin",
    badgeLabel: "User Support",
    employeeId: "SUP-0004",
    email: "seidremedan624@gmail.com",
    title: "Inquiries & Client Care",
    icon: RiCustomerService2Line,
  },
];

export function AdminEmployeeLoginForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [humanVerify, setHumanVerify] = useState<HumanVerificationState | null>(null);
  const humanRef = useRef<HumanVerificationHandle | null>(null);

  // Request Password Reset modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [resetReason, setResetReason] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [isResetPending, startResetTransition] = useTransition();
  const [resetHumanVerify, setResetHumanVerify] = useState<HumanVerificationState | null>(null);
  const resetHumanRef = useRef<HumanVerificationHandle | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("passwordChanged") === "1") {
        setNotice("Your permanent password has been saved. Sign in with your new password to access your workspace.");
      }
    } catch {
      // ignore URL parsing issue
    }
  }, []);

  const handleQuickFill = (profile: (typeof ADMIN_TEST_PROFILES)[number]) => {
    setEmployeeId(profile.employeeId);
    setPassword("Admin@12345678");
    setError(null);
  };

  const submit = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      const result = await loginAdminEmployee(formData);
      if (result.success) {
        try {
          window.sessionStorage.setItem(ADMIN_TAB_SESSION_KEY, "1");
        } catch {
          // ignore storage restriction
        }
        router.replace(result.redirectTo || "/admin/dashboard");
        router.refresh();
      } else {
        setError(result.error || t("admin.login.invalid") || "Invalid Employee ID / Work Email or password.");
        void humanRef.current?.refresh();
      }
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#f4f6f8] dark:bg-[#090d16] text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-4 sm:p-6 md:p-8 lg:p-12 font-['Inter',system-ui,sans-serif]">
      
      {/* ── Main Container: Floating Grand Enterprise Card (Enlarged max-w-[1240px]) ── */}
      <div className="w-full max-w-[1240px] min-h-[720px] lg:min-h-[780px] bg-white dark:bg-zinc-900 rounded-[2.5rem] sm:rounded-[3rem] border border-slate-200/90 dark:border-zinc-800 shadow-2xl p-4 sm:p-6 lg:p-7 flex flex-col lg:flex-row gap-8 lg:gap-10 items-stretch overflow-hidden transition-all duration-300">
        
        {/* ── Left Side: Custom DireSkill Admin Hero with Background Image ── */}
        <div className="w-full lg:w-[50%] xl:w-[52%] relative rounded-[2rem] sm:rounded-[2.5rem] p-8 sm:p-10 lg:p-12 flex flex-col justify-between overflow-hidden text-white shadow-inner min-h-[480px] lg:min-h-[720px]">
          
          {/* Custom DireSkill Site Administrator Photo as Background Image */}
          <Image
            src="/images/admin-login-hero.jpg"
            alt="DireSkill Site Administrator at Workplace"
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 52vw"
            className="object-cover object-center filter brightness-[0.9] contrast-[1.08] transition-transform duration-700 hover:scale-105"
          />

          {/* Emerald Vignette and Dark Protective Gradients for Flawless Text Legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#061b0c] via-[#082210]/55 to-[#061b0c]/65 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#061b0c]/75 via-transparent to-[#061b0c]/35 pointer-events-none" />
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#86efac]/20 blur-3xl pointer-events-none" />

          {/* Top-Left Header: Brand Logo & Wordmark */}
          <div className="relative z-10 flex items-center">
            <DireSkillLogo variant="light" iconSize={36} showWordmark={true} />
          </div>

          {/* Bottom Headline: Bold Dual-Tone Typography matching the Reference Photo */}
          <div className="relative z-10 pt-12">
            <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-white leading-[1.15]">
              {t("adminExtra.login.brandTop")}
            </h1>
            <p className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-[#bef264] leading-[1.15] mt-1">
              {t("adminExtra.login.brandHighlight")}
            </p>
          </div>

        </div>

        {/* ── Right Side: Clean Authentication Form ───────────────────────── */}
        <div className="w-full lg:w-[50%] xl:w-[48%] flex flex-col justify-center px-4 sm:px-8 lg:px-12 py-6 sm:py-10">
          
          {/* Title and Subtitle */}
          <div className="mb-6 sm:mb-8">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-white">
              {t("adminExtra.login.heading")}
            </h2>
            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 mt-2.5 leading-relaxed">
              {t("adminExtra.login.subtitle")}
            </p>
            <p className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Authorized employees only
            </p>
          </div>

          {/* Password Changed Notice */}
          <AnimatePresence mode="wait">
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-5 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm flex items-start gap-3"
              >
                <RiCheckboxCircleFill className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="flex-1 font-medium">{notice}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error Banner */}
          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-5 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-3"
              >
                <RiAlertLine className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                <span className="flex-1 font-medium">{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* The Login Form */}
          <form action={submit} className="space-y-5">
            
            {/* Input 1: Email / Employee ID */}
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                {t("adminExtra.login.emailOrIdLabel")} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  name="employeeId"
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    setError(null);
                  }}
                  placeholder={t("adminExtra.login.emailOrIdPh")}
                  autoComplete="username"
                  className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-800/60 px-4 py-3.5 text-sm sm:text-base text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#22c55e] focus:border-transparent transition-all shadow-sm"
                />
              </div>
            </div>

            {/* Input 2: Password with Eye Toggle */}
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                {t("adminExtra.login.passwordLabel")} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder={t("adminExtra.login.enterPasswordPh")}
                  autoComplete="current-password"
                  className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-800/60 px-4 py-3.5 pr-12 text-sm sm:text-base text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#22c55e] focus:border-transparent transition-all shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showPassword ? t("adminExtra.login.hidePassword") : t("adminExtra.login.showPassword")}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1.5 rounded-lg transition"
                >
                  {showPassword ? (
                    <RiEyeOffLine className="w-5 h-5" />
                  ) : (
                    <RiEyeLine className="w-5 h-5" />
                  )}
                </button>
              </div>

              {/* Forget Password Link */}
              <div className="flex justify-end mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetIdentifier(employeeId);
                    setResetReason("");
                    setResetError(null);
                    setResetSuccess(null);
                    setShowResetModal(true);
                  }}
                  className="text-xs sm:text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:underline transition cursor-pointer"
                >
                  {t("adminExtra.login.forgotPassword")}
                </button>
              </div>
            </div>

            <HumanVerificationField
              ref={humanRef}
              purpose="admin_login"
              theme="auto"
              onChange={setHumanVerify}
            />

            {/* Solid Dark Pill Submit Button (Matches photo: black pill with Login text) */}
            <button
              type="submit"
              disabled={isPending || !humanVerify?.isReady}
              className="w-full rounded-2xl bg-zinc-950 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold py-4 text-base shadow-md hover:shadow-lg transition-all active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2 mt-3 cursor-pointer"
            >
              {isPending ? (
                <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <span>{t("adminExtra.login.loginBtn")}</span>
              )}
            </button>
          </form>

          {/* Divider: OR (Matches reference photo) */}
          <div className="relative my-7 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
            </div>
            <div className="relative bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              {t("adminExtra.login.orQuickTest")}
            </div>
          </div>

          {/* Operational Role Quick Fill Chips */}
          <div className="grid grid-cols-2 gap-3">
            {ADMIN_TEST_PROFILES.map((profile) => {
              const Icon = profile.icon;
              const isCurrent = employeeId === profile.employeeId;
              return (
                <button
                  key={profile.employeeId}
                  type="button"
                  onClick={() => handleQuickFill(profile)}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                    isCurrent
                      ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/50"
                      : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-zinc-200/70 dark:bg-zinc-700/70 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold leading-tight truncate">
                      {profile.badgeLabel}
                    </p>
                    <p className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono truncate">
                      {profile.employeeId}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bottom Footer Note */}
          <div className="text-center mt-7 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            <span>{t("adminExtra.login.noAccount")} </span>
            <a
              href="mailto:superadmin@direskill.com"
              className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t("adminExtra.login.contactSuperAdmin")}
            </a>
          </div>

        </div>

      </div>

      {/* ── Request Admin Password Reset Modal ── */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <RiMailSendLine className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                    Request Super Admin Password Reset
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Your Super Admin resets your account and emails you a one-time password.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Close password reset request modal"
              >
                <RiCloseLine className="w-5 h-5" />
              </button>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2">
                <RiAlertLine className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccess ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs leading-relaxed flex items-start gap-2.5">
                  <RiCheckboxCircleFill className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{resetSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="w-full py-3 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-sm font-semibold cursor-pointer"
                >
                  Back to Admin Login
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setResetError(null);
                  const fd = new FormData(e.currentTarget);
                  startResetTransition(async () => {
                    const res = await requestAdminPasswordReset(fd);
                    if (res.success) {
                      setResetSuccess(res.message || "Reset request submitted to your Super Admin.");
                    } else {
                      setResetError(res.error || "Unable to submit password reset request.");
                      void resetHumanRef.current?.refresh();
                    }
                  });
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Employee ID or Work Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    name="employeeId"
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => {
                      setResetIdentifier(e.target.value);
                      setResetError(null);
                    }}
                    placeholder="e.g. VER-0558 or work@direskill.com"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Reason (Text Only, Optional)
                  </label>
                  <input
                    name="reason"
                    type="text"
                    value={resetReason}
                    onChange={(e) => setResetReason(sanitizeTextOnlyInput(e.target.value, 200))}
                    placeholder="Forgot office password"
                    maxLength={200}
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <HumanVerificationField
                  ref={resetHumanRef}
                  purpose="forgot_password"
                  theme="auto"
                  onChange={setResetHumanVerify}
                />

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isResetPending || !resetHumanVerify?.isReady}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isResetPending ? "Sending Request..." : "Request Reset"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
