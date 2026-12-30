"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { explainRegistrationException, readRegistrationResponse } from "@/lib/auth/registration-response";
import { describeOAuthErrorCode, startGoogleOAuth } from "@/lib/auth/google-client";
import DireSkillLogo from "@/components/shell/DireSkillLogo";
import { HumanVerificationField, type HumanVerificationHandle, type HumanVerificationState } from "@/components/security/HumanVerificationField";
import { sanitizeDigitsOnly, sanitizeTextOnlyInput } from "@/lib/input-validation";

const MAX_REGISTRATION_REQUEST_BYTES = 4_000_000;

export default function ClientRegisterPage() {
  const { t, language, setLanguage } = useLanguage();
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    fullName: "",
    phone: "",
    faydaFinNumber: "",
    faydaDocDataUrl: "",
    faydaDocName: "",
  });
  const [wantsVerification, setWantsVerification] = useState(false);
  const [avatarDataUrl, setAvatarDataUrl] = useState("");
  const [avatarFileName, setAvatarFileName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [authAccount, setAuthAccount] = useState<{ id: string; email: string; emailVerified: boolean } | null>(null);
  const [googleSession, setGoogleSession] = useState<{ id: string; email: string; name: string; avatarUrl: string } | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [fromLoginNotice, setFromLoginNotice] = useState(false);
  const [prefillQuery, setPrefillQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [humanVerify, setHumanVerify] = useState<HumanVerificationState | null>(null);
  const humanRef = useRef<HumanVerificationHandle | null>(null);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
    const params = new URLSearchParams(window.location.search);

    const errParam = params.get("error");
    const errDesc = params.get("error_description");
    if (errParam) {
      const msg = describeOAuthErrorCode(errParam, errDesc);
      if (msg) setError(msg);
    }

    if (params.get("from") === "login") {
      setFromLoginNotice(true);
      const emailPrefill = (params.get("email") || "").trim();
      const phonePrefill = sanitizeDigitsOnly(params.get("phone") || "", 10);
      const nextQuery = new URLSearchParams({ from: "login" });
      if (emailPrefill) nextQuery.set("email", emailPrefill);
      if (phonePrefill) nextQuery.set("phone", phonePrefill);
      setPrefillQuery(`?${nextQuery.toString()}`);
      setFormData((prev) => ({
        ...prev,
        email: prev.email || emailPrefill,
        phone: prev.phone || phonePrefill,
      }));
    }

    if (params.get("provider") !== "google") return;

    fetch("/api/auth/social-profile", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.completed && data.route) {
          router.replace(data.route);
          return;
        }
        if (data.id && data.email && data.emailVerified) {
          setGoogleSession({
            id: String(data.id),
            email: String(data.email),
            name: String(data.name || ""),
            avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : "",
          });
          setFormData((prev) => ({
            ...prev,
            email: String(data.email),
            fullName: prev.fullName || String(data.name || ""),
          }));
          if (typeof data.avatarUrl === "string" && /^https:\/\//i.test(data.avatarUrl)) {
            setAvatarDataUrl((prev) => prev || data.avatarUrl);
            setAvatarFileName((prev) => prev || "Google profile photo");
          }
        }
      })
      .catch(() => undefined);
  }, [router]);

  const handleGoogleContinue = async () => {
    setIsGoogleLoading(true);
    setError("");
    const result = await startGoogleOAuth({
      intent: "client",
      errorPath: "/register/client",
    });
    if (!result.ok) {
      setError(result.error);
      setIsGoogleLoading(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    await fetch("/api/auth/social-profile", { method: "DELETE", credentials: "include" }).catch(() => undefined);
    const { authClient } = await import("@/lib/auth/client");
    await authClient.signOut().catch(() => undefined);
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" }).catch(() => undefined);
    setGoogleSession(null);
    setFormData((prev) => ({ ...prev, email: "", fullName: "" }));
    setAvatarDataUrl("");
    setAvatarFileName("");
    router.replace("/register/client?logout=1");
  };

  useEffect(() => {
    if (error && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [error]);

  const handleFaydaFile = (file: File | null) => {
    if (!file) return;
    const allowedTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowedTypes.includes(file.type)) {
      setError(t("auth.register.client.errDocType"));
      return;
    }
    // Base64 Fayda data is sent with the registration request; keep the raw
    // upload small enough for serverless request-body limits.
    if (file.size > 3 * 1024 * 1024) {
      setError(t("auth.register.client.errDocSize"));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({
        ...prev,
        faydaDocDataUrl: String(reader.result || ""),
        faydaDocName: file.name,
      }));
    };
    reader.onerror = () => setError(t("auth.register.client.errDocRead"));
    reader.readAsDataURL(file);
  };

  const handleAvatarFile = async (file: File | null) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(t("auth.reg.errPhotoType"));
      return;
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setError(t("auth.reg.errPhotoSize"));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error(t("auth.reg.errPhotoRead")));
        image.src = objectUrl;
      });
      const scale = Math.min(1, 800 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error(t("auth.reg.errPhotoPrep"));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.74));
      if (!blob || blob.size > 250 * 1024) throw new Error("Choose a smaller or clearer photo (maximum 250 KB after compression).");
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error(t("auth.reg.errPhotoRead")));
        reader.readAsDataURL(blob);
      });
      setAvatarDataUrl(dataUrl);
      setAvatarFileName(file.name);
      setError("");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : t("auth.reg.errPhotoPrep"));
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You are offline. Connect to the internet to complete registration.");
      return;
    }
    setIsLoading(true);
    setError("");

    const phoneDigits = formData.phone.replace(/\D/g, "");
    const normalizedPhone = phoneDigits.length === 10 && phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;
    if (formData.fullName.trim().length < 2) {
      setError(t("auth.reg.errFullName"));
      setIsLoading(false);
      return;
    }
    if (!avatarDataUrl) {
      setError(t("auth.reg.errPhotoReq"));
      setIsLoading(false);
      return;
    }
    if (!/^\d{9}$/.test(normalizedPhone)) {
      setError(t("auth.reg.errPhone9"));
      setIsLoading(false);
      return;
    }

    const isSocialRegistration = Boolean(
      googleSession &&
      googleSession.email.trim().toLowerCase() === formData.email.trim().toLowerCase()
    );
    const password = formData.password;
    if (!isSocialRegistration || password.length > 0) {
      const hasUppercase = /[A-Z]/.test(password);
      const hasLowercase = /[a-z]/.test(password);
      const hasDigit = /[0-9]/.test(password);
      const hasSpecial = /[^A-Za-z0-9]/.test(password);

      if (password.length < 8 || !hasUppercase || !hasLowercase || !hasDigit || !hasSpecial) {
        setError(t("auth.register.client.errPassword"));
        setIsLoading(false);
        return;
      }
    }

    if (wantsVerification) {
      if (!formData.faydaFinNumber || !formData.faydaDocDataUrl) {
        setError(t("auth.register.client.errBothRequired"));
        setIsLoading(false);
        return;
      }
      if (!/^\d{12}$/.test(formData.faydaFinNumber)) {
        setError(t("auth.register.client.errFinDigits"));
        setIsLoading(false);
        return;
      }
      if (!formData.faydaDocDataUrl) {
        setError(t("auth.register.client.errDocRequired"));
        setIsLoading(false);
        return;
      }
    }

    const preflightPayload = {
      ...formData,
      email: formData.email.trim(),
      phone: normalizedPhone,
      faydaFinNumber: wantsVerification ? formData.faydaFinNumber : "",
      faydaDocDataUrl: wantsVerification ? formData.faydaDocDataUrl : "",
      avatarDataUrl,
      role: "client",
      neonUserId: authAccount?.id || "00000000-0000-4000-8000-000000000000",
    };
    if (new TextEncoder().encode(JSON.stringify(preflightPayload)).byteLength > MAX_REGISTRATION_REQUEST_BYTES) {
      setError(t("auth.reg.errPayloadTooLarge"));
      setIsLoading(false);
      return;
    }

    let createdFreshAuthAccount = false;
    const cleanEmail = formData.email.trim();
    const normalizedEmailKey = cleanEmail.toLowerCase();
    let resolvedUserId = "";
    try {
      const preflightRes = await fetch("/api/auth/register-preflight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          phone: normalizedPhone,
          password: formData.password,
          isSocialRegistration,
          fullName: formData.fullName.trim(),
          role: "client",
          wantsVerification,
          faydaFinNumber: wantsVerification ? formData.faydaFinNumber : "",
          humanVerification: {
            token: humanVerify?.token || "",
            answer: humanVerify?.answer || "",
            recaptchaToken: humanVerify?.recaptchaToken || "",
            turnstileToken: humanVerify?.turnstileToken || "",
            honeypot: humanVerify?.honeypot || "",
          },
        }),
      });
      const preflightData = await preflightRes.json().catch(() => ({}));
      if (!preflightRes.ok) {
        setError(preflightData.error || t("auth.reg.errProfileFail"));
        void humanRef.current?.refresh();
        setIsLoading(false);
        return;
      }

      if (preflightData.purgedIncompleteAccount) {
        setAuthAccount(null);
      }
      const matchingAccount = !preflightData.purgedIncompleteAccount && authAccount?.email === normalizedEmailKey
        ? authAccount
        : null;
      resolvedUserId = isSocialRegistration
        ? googleSession!.id
        : matchingAccount?.id || "";
      let resolvedEmailVerified = isSocialRegistration
        ? true
        : matchingAccount?.emailVerified || false;
      const { authClient } = await import("@/lib/auth/client");

      if (!resolvedUserId) {
        const { data, error: signUpError } = await authClient.signUp.email({
          email: cleanEmail,
          password: formData.password,
          name: formData.fullName.trim(),
        });

        if (signUpError || !data?.user?.id) {
          const msg = `${signUpError?.code || ""} ${signUpError?.message || ""}`.toLowerCase();
          if (msg.includes("exist") || msg.includes("already") || signUpError?.status === 422) {
            const { data: signInData, error: signInErr } = await authClient.signIn.email({
              email: cleanEmail,
              password: formData.password,
            }, {
              headers: preflightData.registrationSignInPass
                ? { "x-human-verification": JSON.stringify({ registrationSignInPass: preflightData.registrationSignInPass }) }
                : undefined,
            });
            if (signInData?.user?.id) {
              resolvedUserId = signInData.user.id;
              resolvedEmailVerified = Boolean(signInData.user.emailVerified);
              setAuthAccount({
                id: resolvedUserId,
                email: normalizedEmailKey,
                emailVerified: resolvedEmailVerified,
              });
            } else if (
              signInErr &&
              /verify/i.test(`${signInErr.code || ""} ${signInErr.message || ""}`)
            ) {
              resolvedUserId = "00000000-0000-4000-8000-000000000000";
              resolvedEmailVerified = false;
            } else if (
              signInErr &&
              (signInErr.status === 401 || /invalid/i.test(`${signInErr.code || ""} ${signInErr.message || ""}`))
            ) {
              setError("An account with this email already exists. Enter its password to continue registration, or log in.");
              setIsLoading(false);
              return;
            } else {
              setError(signInErr?.message || signUpError?.message || t("auth.reg.errSignupLogin"));
              setIsLoading(false);
              return;
            }
          } else {
            setError(signUpError?.message || t("auth.reg.errSignupLogin"));
            setIsLoading(false);
            return;
          }
        } else {
          resolvedUserId = data.user.id;
          resolvedEmailVerified = Boolean(data.user.emailVerified);
          createdFreshAuthAccount = !resolvedEmailVerified;
          setAuthAccount({
            id: resolvedUserId,
            email: normalizedEmailKey,
            emailVerified: resolvedEmailVerified,
          });
        }
      }

      // Create profile BEFORE sending the OTP email so users never get an OTP while stuck on registration
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          email: cleanEmail,
          phone: normalizedPhone,
          faydaFinNumber: wantsVerification ? formData.faydaFinNumber : "",
          faydaDocDataUrl: wantsVerification ? formData.faydaDocDataUrl : "",
          avatarDataUrl,
          role: "client",
          neonUserId: resolvedUserId,
          rollbackOnFailure: createdFreshAuthAccount,
        }),
      });

      const profileData = await readRegistrationResponse(res);

      if (!res.ok) {
        if (createdFreshAuthAccount) {
          setAuthAccount(null);
          await fetch("/api/auth/register-rollback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: cleanEmail,
              password: formData.password,
              neonUserId: resolvedUserId || undefined,
              registrationSignInPass: preflightData.registrationSignInPass,
            }),
          }).catch(() => undefined);
          createdFreshAuthAccount = false;
        }
        setError(profileData.error || t("auth.reg.errProfileFail"));
        return;
      }
      createdFreshAuthAccount = false;

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("direskill_just_registered", "true");
      }

      if (!resolvedEmailVerified) {
        const otpResult = await authClient.emailOtp
          .sendVerificationOtp({
            email: cleanEmail,
            type: "email-verification",
          })
          .catch((otpErr: any) => ({ error: otpErr || { message: "send_failed" } }));
        if (otpResult?.error) {
          console.error("[CLIENT_REGISTRATION_OTP_SEND_ERROR]", otpResult.error);
          setAuthAccount(null);
          await fetch("/api/auth/register-rollback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: cleanEmail,
              password: formData.password,
              neonUserId: resolvedUserId || undefined,
              registrationSignInPass: preflightData.registrationSignInPass,
            }),
          }).catch(() => undefined);
          setError("We could not send your email verification code. No partial account was saved—please verify your email and try again.");
          return;
        }
        window.location.assign(`/otp-verification?email=${encodeURIComponent(cleanEmail)}&role=client&registered=true`);
      } else if (isSocialRegistration) {
        window.location.assign("/client/dashboard?onboarding=1");
      } else {
        window.location.assign("/login?registered=true");
      }
    } catch (err: any) {
      if (createdFreshAuthAccount) {
        setAuthAccount(null);
        await fetch("/api/auth/register-rollback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: cleanEmail,
            password: formData.password,
            neonUserId: resolvedUserId || undefined,
          }),
        }).catch(() => undefined);
      }
      console.error("Registration Error:", err);
      setError(explainRegistrationException(err));
    } finally {
      setIsLoading(false);
    }
  };

  if (!mounted) return null;

  return (
    <div className="min-h-[100dvh] w-full flex bg-[#09090b] text-white font-inter overflow-x-hidden selection:bg-green-400/30">
      
      {/* Desktop Art / Branding Side (Left) */}
      <div className="hidden lg:flex w-1/2 relative bg-[#09090b] border-r border-zinc-800/50 overflow-hidden items-center justify-center p-12 select-none">
        
        {/* Background Image: Highly Visible 3D Artisan on Construction Site */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img 
            src="/images/artisan-register-hero.jpg" 
            alt={t("auth.reg.bgAlt")} 
            className="w-full h-full object-cover object-top opacity-90 scale-100 transition-transform duration-1000"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/30 to-[#09090b]/40" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09090b]/30 via-transparent to-[#09090b]/40" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-green-500/10 blur-[140px] pointer-events-none rounded-full mix-blend-screen" />
        </div>
        
        <div className="absolute top-12 left-12 z-20">
          <DireSkillLogo variant="light" iconSize={42} showWordmark={true} />
        </div>

        <div className="relative z-10 flex flex-col items-center text-center max-w-md">
          <div className="w-20 h-20 mb-8 flex items-center justify-center">
            <img src="/direskill_icon.png" alt="DireSkill Emblem" className="w-full h-full object-contain drop-shadow-[0_12px_32px_rgba(0,0,0,0.85)] filter" />
          </div>
          <h2 className="text-5xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]">
            {t("auth.marketing.clientTitle")}
          </h2>
        </div>
        
        <div className="absolute bottom-12 left-12 flex items-center gap-4 text-sm font-medium text-zinc-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] z-20">
          <Link href="/privacy" className="hover:text-green-400 transition-colors">{t("auth.privacy")}</Link>
          <span>&bull;</span>
          <Link href="/terms" className="hover:text-green-400 transition-colors">{t("auth.terms")}</Link>
        </div>
      </div>

      {/* Form Side (Right on Desktop, Full on Mobile) */}
      <div className="w-full lg:w-1/2 flex items-center justify-center relative min-h-[100dvh]">
        
        {/* Mobile Ambient Glow */}
        <div className="lg:hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-green-500/10 blur-[150px] pointer-events-none rounded-full" />

        <div className="w-full max-w-[420px] px-6 py-12 z-10 flex flex-col min-h-[100dvh] items-center justify-center relative">
          
          {/* Header Section */}
          <div className="flex flex-col items-center mb-8 space-y-4 w-full">
            <div className="mb-2">
              <DireSkillLogo variant="light" iconSize={44} showWordmark={true} />
            </div>
            
            <div className="text-center space-y-2">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white flex items-center justify-center gap-2">
                {t("auth.register.client.title")} <span>✨</span>
              </h1>
              <p className="text-zinc-400 text-sm font-medium">
                {t("auth.register.client.subtitle")}
              </p>
              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setLanguage(language === "en" ? "am" : language === "am" ? "om" : "en")}
                  className="px-3 py-1 rounded-full border border-zinc-800 text-[11px] font-bold text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
                >
                  {language === "en" ? "አማርኛ" : language === "am" ? "Afaan Oromoo" : "English"}
                </button>
              </div>
            </div>
          </div>

          {fromLoginNotice && !error && (
            <div className="mb-6 w-full rounded-2xl border border-green-400/25 bg-green-400/10 p-4 text-xs sm:text-sm font-medium text-green-200 leading-relaxed">
              No DireSkill account matched your sign-in details. Register as a Client below, or{" "}
              <Link href={`/register/worker${prefillQuery}`} className="font-bold text-green-400 underline underline-offset-4 hover:text-green-300">
                register as a Skilled Worker
              </Link>
              .
            </div>
          )}

          <AnimatePresence mode="wait">
            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-2xl text-sm font-semibold flex items-center gap-3 mb-6 w-full"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          {!googleSession && (
            <div className="w-full mb-5 space-y-3">
              <button
                type="button"
                onClick={handleGoogleContinue}
                disabled={isGoogleLoading}
                className="w-full h-11 bg-zinc-900 border border-zinc-700/70 hover:border-zinc-500 text-white rounded-full font-semibold text-sm flex items-center justify-center gap-3 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
              >
                <svg width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {isGoogleLoading ? "Connecting Google..." : "Continue with Google"}
              </button>
              <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-widest text-zinc-600">
                <div className="h-px flex-1 bg-zinc-800" />
                <span>or</span>
                <div className="h-px flex-1 bg-zinc-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 w-full">
            {/* Profile Photo */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between ml-1">
                <label className="text-[13px] font-medium text-zinc-300">{t("auth.reg.profilePhoto")} <span className="text-red-400">*</span></label>
                {avatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => { setAvatarDataUrl(""); setAvatarFileName(""); }}
                    className="text-[11px] text-zinc-400 hover:text-red-400 transition-colors"
                  >
                    {t("auth.reg.remove")}
                  </button>
                )}
              </div>
              <label className={`flex min-h-14 cursor-pointer items-center gap-3.5 rounded-xl border border-dashed px-4 py-3 text-sm transition-all ${
                avatarDataUrl
                  ? "border-green-400/60 bg-green-400/5 text-zinc-200"
                  : "border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:border-zinc-700"
              }`}>
                {avatarDataUrl ? (
                  <img src={avatarDataUrl} alt={t("auth.reg.profilePhoto")} className="h-11 w-11 rounded-full object-cover border border-green-400/40 shrink-0" />
                ) : (
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-800 text-zinc-400 font-bold text-lg shrink-0">+</span>
                )}
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-xs text-white">
                    {avatarFileName || t("auth.reg.addClearPhoto")}
                  </span>
                  <span className="block text-[11px] text-zinc-500">
                    {avatarDataUrl ? t("auth.reg.changePhoto") : t("auth.reg.photoHint")}
                  </span>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => handleAvatarFile(event.target.files?.[0] ?? null)}
                />
              </label>
              <p className="ml-1 text-[11px] leading-4 text-zinc-500">{t("auth.reg.photoPrivacyClient")}</p>
            </div>

            {/* Display Name Input */}
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-zinc-300 ml-1">{t("auth.register.client.displayName")}</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: sanitizeTextOnlyInput(e.target.value, 120) })}
                  className="w-full h-12 px-4 bg-zinc-900/80 border border-zinc-800 rounded-xl focus:border-green-400 focus:ring-1 focus:ring-green-400 outline-none transition-all placeholder:text-zinc-500 font-medium text-sm text-white shadow-inner"
                  placeholder={t("auth.register.client.displayNamePlaceholder")}
                />
              </div>
            </div>

            {/* Email Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between ml-1">
                <label className="text-[13px] font-medium text-zinc-300">{t("auth.register.client.email")}</label>
                {googleSession && (
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-green-400/30 bg-green-400/10 px-2 py-0.5 text-[10px] font-bold text-green-400">
                      ✓ Google Verified
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchGoogleAccount}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-white underline underline-offset-2 cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                )}
              </div>
              <div className="relative">
                <input
                  type="email"
                  required
                  readOnly={Boolean(googleSession)}
                  value={formData.email}
                  onChange={(e) => {
                    if (!googleSession) setFormData({ ...formData, email: e.target.value });
                  }}
                  className={`w-full h-12 px-4 border rounded-xl outline-none transition-all placeholder:text-zinc-500 font-medium text-sm shadow-inner ${
                    googleSession
                      ? "bg-zinc-900/50 border-green-400/30 text-zinc-300 cursor-not-allowed"
                      : "bg-zinc-900/80 border-zinc-800 focus:border-green-400 focus:ring-1 focus:ring-green-400 text-white"
                  }`}
                  placeholder="name@email.com"
                />
              </div>
            </div>

            {/* Phone Input with Unified Group Styling */}
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-zinc-300 ml-1">{t("auth.register.client.phone")}</label>
              <div className="relative flex rounded-xl border border-zinc-800 bg-zinc-900/80 overflow-hidden focus-within:border-green-400 focus-within:ring-1 focus-within:ring-green-400 transition-all shadow-inner">
                <div className="h-12 px-3.5 bg-zinc-800/80 border-r border-zinc-800 flex items-center justify-center text-zinc-400 font-semibold text-sm select-none">
                  +251
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={formData.phone}
                  onChange={(e) => {
                    const val = sanitizeDigitsOnly(e.target.value, 10);
                    setFormData({ ...formData, phone: val });
                  }}
                  onBlur={(e) => {
                    let val = e.target.value;
                    if (val.startsWith("0") && val.length === 10) {
                      val = val.substring(1);
                      setFormData({ ...formData, phone: val });
                    }
                  }}
                  className="w-full h-12 px-4 bg-transparent outline-none placeholder:text-zinc-500 font-medium text-sm text-white"
                  placeholder="9XX XXX XXX"
                />
              </div>
            </div>

            {/* Password Input */}
            <div className="space-y-1.5">
              <label className="text-[13px] font-medium text-zinc-300 ml-1">
                {t("admin.common.password")}
                {googleSession && (
                  <span className="ml-1.5 text-[11px] font-normal text-zinc-400">
                    (Optional — add one to also log in with email &amp; password)
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required={!googleSession}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full h-12 pl-4 pr-12 bg-zinc-900/80 border border-zinc-800 rounded-xl focus:border-green-400 focus:ring-1 focus:ring-green-400 outline-none transition-all placeholder:text-zinc-500 font-medium text-sm text-white shadow-inner"
                  placeholder={googleSession ? "Leave blank for Google sign-in, or set a password" : t("auth.register.client.passwordPlaceholder")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center transition-colors text-zinc-500 hover:text-white"
                  aria-label={showPassword ? t("auth.reset.hidePass") : t("auth.reset.showPass")}
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Optional Fayda Section */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 transition-all">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-bold text-zinc-100">{t("auth.register.client.optionalFayda")}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
                    {t("auth.register.client.optionalFaydaDesc")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWantsVerification((value) => !value);
                    setError("");
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold active:scale-95 transition-all ${
                    wantsVerification ? "bg-green-400 text-black shadow-sm" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                  }`}
                >
                  {wantsVerification ? t("auth.register.client.enabled") : t("auth.register.client.verify")}
                </button>
              </div>

              {wantsVerification && (
                <div className="space-y-3 pt-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={formData.faydaFinNumber}
                    onChange={(e) => setFormData({ ...formData, faydaFinNumber: e.target.value.replace(/\D/g, "").slice(0, 12) })}
                    className="w-full h-11 px-4 bg-zinc-950/80 border border-zinc-800 rounded-xl focus:border-green-400 focus:ring-1 focus:ring-green-400 outline-none transition-all placeholder:text-zinc-500 font-medium text-sm text-white"
                    placeholder={t("auth.register.client.finPlaceholder")}
                  />
                  <label className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-zinc-950/80 px-4 text-xs font-semibold text-zinc-300 hover:border-green-400/60 transition-colors">
                    <input
                      type="file"
                      className="hidden"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={(e) => handleFaydaFile(e.target.files?.[0] || null)}
                    />
                    {formData.faydaDocName || t("auth.register.client.uploadFayda")}
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setWantsVerification(false);
                        setFormData({ ...formData, faydaFinNumber: "", faydaDocDataUrl: "", faydaDocName: "" });
                      }}
                      className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-300 transition-colors"
                    >
                      {t("auth.register.client.skip")}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <HumanVerificationField
              ref={humanRef}
              purpose="register_client"
              theme="dark"
              onChange={setHumanVerify}
            />

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading || !humanVerify?.isReady}
                className="w-full h-12 bg-green-400 hover:bg-green-500 text-black rounded-full font-bold text-sm active:scale-[0.98] transition-all disabled:opacity-60 shadow-[0_0_20px_-5px_rgba(74,222,128,0.4)] flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                ) : (
                  wantsVerification ? t("auth.register.client.submitWithVerification") : t("auth.register.client.submit")
                )}
              </button>
            </div>
          </form>

          {/* Switch to Worker */}
          <div className="mt-8 pt-6 border-t border-zinc-800/80 w-full text-center">
            <Link href={`/register/worker${prefillQuery}`} className="text-[13px] font-bold text-green-400 hover:text-green-300 transition-colors tracking-wide">
              {t("auth.register.client.switchWorker")} &rarr;
            </Link>
          </div>

          {/* Footer */}
          <p className="text-center text-[13px] text-zinc-400 font-medium mt-auto pt-10 pb-6 w-full">
            {t("auth.register.client.haveAccount")}{" "}
            <Link href="/login" className="text-green-400 font-bold hover:text-green-300 transition-colors">
              {t("auth.register.client.signIn")}
            </Link>
          </p>

        </div>
      </div>
    </div>
  );
}
