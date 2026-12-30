"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { explainRegistrationException, readRegistrationResponse } from "@/lib/auth/registration-response";
import { describeOAuthErrorCode, startGoogleOAuth } from "@/lib/auth/google-client";
import { DIRE_DAWA_DISTRICTS } from "@/lib/dire-dawa-districts";
import DireSkillLogo from "@/components/shell/DireSkillLogo";
import { HumanVerificationField, type HumanVerificationHandle, type HumanVerificationState } from "@/components/security/HumanVerificationField";

// Modular Components
import RegistrationSidebar from "./components/RegistrationSidebar";
import RegistrationSuccess from "./components/RegistrationSuccess";
import StepIdentity from "./components/StepIdentity";
import StepIdCompliance from "./components/StepIdCompliance";
import StepServiceParameters from "./components/StepServiceParameters";
import StepReview from "./components/StepReview";

const MAX_REGISTRATION_REQUEST_BYTES = 4_000_000;

export default function WorkerRegisterPage() {
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessingId, setIsProcessingId] = useState(false);
  const [faydaFileName, setFaydaFileName] = useState("");
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
  const [trainingCertificates, setTrainingCertificates] = useState<File[]>([]);
  const [authAccount, setAuthAccount] = useState<{ id: string; email: string; emailVerified: boolean } | null>(null);
  const [googleSession, setGoogleSession] = useState<{ id: string; email: string; name: string; avatarUrl: string } | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [fromLoginNotice, setFromLoginNotice] = useState(false);
  const [error, setError] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [humanVerify, setHumanVerify] = useState<HumanVerificationState | null>(null);
  const humanRef = useRef<HumanVerificationHandle | null>(null);
  
  const { t, language, setLanguage } = useLanguage();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    fullName: "", phone: "", email: "", dateOfBirth: "", gender: "",
    skills: [] as string[], experience: "", location: "", password: "", faydaDocUrl: "", faydaFinNumber: "",
  });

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
      const phonePrefill = (params.get("phone") || "").replace(/\D/g, "").slice(0, 10);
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
          const avatarUrl = typeof data.avatarUrl === "string" && /^https:\/\//i.test(data.avatarUrl) ? data.avatarUrl : "";
          setGoogleSession({
            id: String(data.id),
            email: String(data.email),
            name: String(data.name || ""),
            avatarUrl,
          });
          setFormData((prev) => ({
            ...prev,
            email: String(data.email),
            fullName: prev.fullName || String(data.name || ""),
          }));
          if (avatarUrl) {
            setProfilePhotoPreview((prev) => prev || avatarUrl);
          }
        }
      })
      .catch(() => undefined);
  }, [router]);

  const isSocialRegistration = Boolean(
    googleSession &&
    googleSession.email.trim().toLowerCase() === formData.email.trim().toLowerCase()
  );

  const handleGoogleContinue = async () => {
    setIsGoogleLoading(true);
    setError("");
    const result = await startGoogleOAuth({
      intent: "worker",
      errorPath: "/register/worker",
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
    setProfilePhotoPreview("");
    router.replace("/register/worker?logout=1");
  };

  useEffect(() => {
    if (error && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [error]);

  const categories = ["Electrician", "Plumber", "Painter", "Satellite Dish Installer", "House Finishing", "Others"];
  const locations = [...DIRE_DAWA_DISTRICTS];

  const validateStep = () => {
    setError("");
    if (
      step === 1 &&
      (!formData.fullName || !formData.email || !formData.phone || !formData.dateOfBirth || !formData.gender || (!isSocialRegistration && !formData.password))
    ) {
      setError(t("register.errors.fill_all"));
      return false;
    }
    if (step === 1) {
      if (formData.fullName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        setError("Enter your full name and a valid email address.");
        return false;
      }
      const normalizedPhone = formData.phone.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, "");
      if (!/^\d{9}$/.test(normalizedPhone)) {
        setError("Enter your phone number as 9 digits, without the +251 country code.");
        return false;
      }
      const password = formData.password;
      if (!isSocialRegistration || password.length > 0) {
        const hasUppercase = /[A-Z]/.test(password);
        const hasLowercase = /[a-z]/.test(password);
        const hasDigit = /[0-9]/.test(password);
        const hasSpecial = /[^A-Za-z0-9]/.test(password);

        if (password.length < 8 || !hasUppercase || !hasLowercase || !hasDigit || !hasSpecial) {
          setError(t("register.errors.password_complexity"));
          return false;
        }
      }
    }
    if (step === 2 && !formData.faydaDocUrl) {
      setError(t("register.errors.fayda_required"));
      return false;
    }
    if (step === 2 && !/^\d{12}$/.test(formData.faydaFinNumber)) {
      setError("Enter your 12-digit Fayda FIN. It will be stored securely and only revealed to authorized reviewers during verification.");
      return false;
    }
    if (step === 2 && !profilePhoto && !(isSocialRegistration && googleSession?.avatarUrl)) {
      setError("Upload a clear profile photo showing your own face. Admins compare it with your Fayda ID.");
      return false;
    }
    if (step === 3 && (formData.skills.length === 0 || !formData.location)) {
      setError(t("register.errors.expertise_required"));
      return false;
    }
    return true;
  };

  const nextStep = () => validateStep() && (setStep(s => s + 1), window.scrollTo({ top: 0, behavior: "smooth" }));
  const prevStep = () => (setStep(s => s - 1), window.scrollTo({ top: 0, behavior: "smooth" }));

  const readImage = (file: File) => new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t("register.errors.image_read")));
    };
    image.src = url;
  });

  const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t("register.errors.image_prepare")));
    reader.readAsDataURL(blob);
  });

  const prepareFaydaDocument = async (file: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(t("register.errors.fayda_image_required"));
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError(t("register.errors.fayda_image_size"));
      return;
    }

    setIsProcessingId(true);
    setError("");

    try {
      const image = await readImage(file);
      const maxSide = 1000;
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error(t("register.errors.image_preview"));
      }

      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
      if (!blob || blob.size > 550 * 1024) {
        throw new Error(t("register.errors.image_compress"));
      }

      const dataUrl = await blobToDataUrl(blob);
      setFormData((prev) => ({ ...prev, faydaDocUrl: dataUrl }));
      setFaydaFileName(file.name);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t("register.errors.fayda_attach"));
    } finally {
      setIsProcessingId(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await prepareFaydaDocument(e.target.files?.[0] as File);
    e.target.value = "";
  };

  const handleProfilePhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image for your profile photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose a profile photo smaller than 10 MB.");
      return;
    }
    try {
      const image = await readImage(file);
      const scale = Math.min(1, 800 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare profile photo.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.74));
      if (!blob || blob.size > 250 * 1024) throw new Error("Choose a smaller or clearer profile photo (maximum 250 KB after compression).");
      const outType = blob.type === "image/png" || blob.type === "image/webp" ? blob.type : "image/jpeg";
      const outExt = outType === "image/png" ? "png" : outType === "image/webp" ? "webp" : "jpg";
      const compressed = new File([blob], `profile-photo.${outExt}`, { type: outType });
      setProfilePhoto(compressed);
      setProfilePhotoPreview(URL.createObjectURL(compressed));
      setError("");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "Could not prepare profile photo.");
    }
  };

  const handleTrainingCertificates = (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files);
    const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
    if (selected.some((file) => !allowedTypes.has(file.type))) {
      setError("Certificates must be PDF, JPG, PNG, or WEBP files.");
      return;
    }
    if (selected.some((file) => file.size > 1024 * 1024)) {
      setError("Each certificate must be 1 MB or smaller.");
      return;
    }
    if (selected.length + trainingCertificates.length > 5) {
      setError("Upload up to 5 certificates.");
      return;
    }
    if (selected.reduce((total, file) => total + file.size, 0) + trainingCertificates.reduce((total, file) => total + file.size, 0) > 2 * 1024 * 1024) {
      setError("All certificates together must be 2 MB or smaller.");
      return;
    }
    setTrainingCertificates((current) => [...current, ...selected]);
    setError("");
  };

  const handleRemoveCertificate = (index: number) => {
    setTrainingCertificates((current) => current.filter((_, i) => i !== index));
  };

  const toggleSkill = (skill: string) => {
    setFormData(prev => ({
      ...prev,
      skills: prev.skills.includes(skill) ? prev.skills.filter(s => s !== skill) : [...prev.skills, skill]
    }));
  };

  const handleSubmit = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You are offline. Connect to the internet to complete worker registration.");
      return;
    }
    setIsLoading(true);
    setError("");
    const preflightPayload = {
      ...formData,
      phone: formData.phone.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, ""),
      email: formData.email.trim(),
      district: formData.location,
      role: "worker",
      bio: formData.experience,
      neonUserId: authAccount?.id || "00000000-0000-4000-8000-000000000000",
    };
    const estimatedMultipartBytes =
      new TextEncoder().encode(JSON.stringify(preflightPayload)).byteLength +
      (profilePhoto?.size || 0) +
      trainingCertificates.reduce((total, file) => total + file.size, 0) +
      4096;
    if (estimatedMultipartBytes > MAX_REGISTRATION_REQUEST_BYTES) {
      setError("Your registration files are too large together. Reduce their size and try again.");
      setIsLoading(false);
      return;
    }

    let createdFreshAuthAccount = false;
    const cleanEmail = formData.email.trim();
    const normalizedEmailKey = cleanEmail.toLowerCase();
    const normalizedPhone = formData.phone.replace(/\D/g, "").replace(/^0(?=\d{9}$)/, "");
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
          role: "worker",
          faydaFinNumber: formData.faydaFinNumber,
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
        setError(preflightData.error || t("register.errors.submission_failed"));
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
              setError(signInErr?.message || signUpError?.message || "Could not create your login account.");
              setIsLoading(false);
              return;
            }
          } else {
            setError(signUpError?.message || "Could not create your login account.");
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

      const profilePayload = {
        ...formData,
        phone: normalizedPhone,
        email: cleanEmail,
        district: formData.location,
        role: "worker",
        bio: formData.experience,
        avatarDataUrl: !profilePhoto && isSocialRegistration ? googleSession?.avatarUrl || "" : undefined,
        neonUserId: resolvedUserId,
        rollbackOnFailure: createdFreshAuthAccount,
      };
      const registrationBody = new FormData();
      registrationBody.set("payload", JSON.stringify(profilePayload));
      if (profilePhoto) registrationBody.set("profilePhoto", profilePhoto);
      trainingCertificates.forEach((file) => registrationBody.append("trainingCertificates", file));

      // Create profile BEFORE sending the OTP email so users always reach /otp-verification once OTP is dispatched
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        body: registrationBody,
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
        setError(profileData.error || t("register.errors.submission_failed"));
        return;
      }
      createdFreshAuthAccount = false;

      if (!resolvedEmailVerified) {
        const otpResult = await authClient.emailOtp
          .sendVerificationOtp({
            email: cleanEmail,
            type: "email-verification",
          })
          .catch((otpErr: any) => ({ error: otpErr || { message: "send_failed" } }));
        if (otpResult?.error) {
          console.error("[WORKER_REGISTRATION_OTP_SEND_ERROR]", otpResult.error);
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
          setError("We could not send your email verification code. No partial account was saved—please check your email and try again.");
          return;
        }
        window.location.assign(`/otp-verification?email=${encodeURIComponent(cleanEmail)}&role=worker&registered=true`);
      } else if (isSocialRegistration) {
        window.location.assign("/worker/pending-verification?onboarding=1");
      } else {
        setIsSuccess(true);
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
      console.error("Worker Registration Error:", err);
      setError(explainRegistrationException(err) || t("register.errors.network_timeout"));
    } finally {
      setIsLoading(false);
    }
  };

  if (!mounted) return null;
  if (isSuccess) return <RegistrationSuccess />;

  const stepTitles = [
    t("register.step1.title"), t("register.step2.title"), 
    t("register.step3.title"), t("register.step4.title")
  ];

  return (
    <div className="min-h-[100dvh] w-full flex bg-[#09090b] text-white font-inter overflow-x-hidden selection:bg-green-400/30">
      <RegistrationSidebar />

      <div className="w-full lg:w-1/2 flex items-center justify-center relative min-h-[100dvh]">
        <div className="lg:hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-green-500/10 blur-[150px] pointer-events-none rounded-full" />

        <div className="w-full max-w-[480px] px-6 py-12 z-10 flex flex-col min-h-[100dvh] items-center justify-center relative">
          <div className="flex flex-col items-center mb-8 space-y-4 w-full">
            <div className="mb-2">
              <DireSkillLogo variant="light" iconSize={44} showWordmark={true} />
            </div>
            
            <div className="text-center space-y-1.5">
              <h1 className="text-[28px] font-bold tracking-tight text-white flex items-center justify-center gap-2">
                {stepTitles[step - 1]}
              </h1>
              <div className="flex items-center justify-center gap-3">
                  <div className="text-zinc-500 text-[13px] font-black uppercase tracking-widest">
                    {t("register.steps.phase")} {step} {t("register.steps.of")} 4
                  </div>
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

          <div className="w-full h-1 bg-zinc-900 rounded-full mb-8 overflow-hidden">
            <motion.div animate={{ width: `${(step / 4) * 100}%` }} className="h-full bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.5)]" />
          </div>

          {fromLoginNotice && !error && (
            <div className="mb-6 w-full rounded-2xl border border-green-400/25 bg-green-400/10 p-4 text-xs sm:text-sm font-medium text-green-200 leading-relaxed">
              No DireSkill account matched your sign-in details. Complete your Skilled Worker registration below.
            </div>
          )}

          <AnimatePresence mode="wait">
            {error && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-sm font-semibold flex items-center gap-3 mb-6 w-full shadow-[0_0_20px_rgba(239,68,68,0.1)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="w-full">
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="space-y-6">
                {step === 1 && (
                  <>
                    {!isSocialRegistration && (
                      <div className="space-y-3">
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
                    <StepIdentity
                      formData={formData}
                      setFormData={setFormData}
                      isGoogleSignup={isSocialRegistration}
                      onSwitchGoogleAccount={handleSwitchGoogleAccount}
                    />
                  </>
                )}
                {step === 2 && (
                  <StepIdCompliance
                    formData={formData}
                    setFormData={setFormData}
                    fileInputRef={fileInputRef}
                    handleFileUpload={handleFileUpload}
                    handleFileDrop={prepareFaydaDocument}
                    isProcessing={isProcessingId}
                    fileName={faydaFileName}
                    profilePhotoPreview={profilePhotoPreview}
                    onProfilePhoto={handleProfilePhoto}
                    trainingCertificates={trainingCertificates}
                    onTrainingCertificates={handleTrainingCertificates}
                    onRemoveCertificate={handleRemoveCertificate}
                  />
                )}
                {step === 3 && <StepServiceParameters formData={formData} setFormData={setFormData} toggleSkill={toggleSkill} categories={categories} locations={locations} />}
                {step === 4 && (
                  <>
                    <StepReview formData={formData} profilePhotoPreview={profilePhotoPreview} trainingCertificates={trainingCertificates} />
                    <HumanVerificationField
                      ref={humanRef}
                      purpose="register_worker"
                      theme="dark"
                      onChange={setHumanVerify}
                    />
                  </>
                )}

                <div className="flex gap-3 pt-4">
                  {step > 1 && (
                    <button type="button" onClick={prevStep} className="w-24 h-12 rounded-full font-bold text-xs text-zinc-400 hover:text-white border border-zinc-800 hover:bg-zinc-900 active:scale-[0.98] transition-all">
                      {t("common.back")}
                    </button>
                  )}
                  <button type="button" onClick={step === 4 ? handleSubmit : nextStep} disabled={isLoading || (step === 4 && !humanVerify?.isReady)} className={`h-12 rounded-full font-bold text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 ${step === 4 ? "flex-1 bg-green-400 text-black shadow-lg shadow-green-400/20" : "flex-1 bg-zinc-100 text-black hover:bg-white"} disabled:opacity-50`}>
                    {isLoading ? <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : (
                      <>{step === 4 ? t("register.step4.title") : t("common.next")}
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <p className="text-center text-[13px] text-zinc-400 font-medium mt-auto pt-10 pb-6 w-full">
            Already registered? <Link href="/login" className="text-green-400 font-bold hover:text-green-300 transition-colors">{t("common.login")}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
