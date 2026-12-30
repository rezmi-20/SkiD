"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { deleteMyAccount, submitClientIdentityVerification, updateProfile } from "@/lib/actions/profile";
import { handleAppSignOut } from "@/lib/auth/sign-out-client";
import { prepareFaydaDocumentUpload } from "@/lib/fayda-client-upload";
import { DIRE_DAWA_DISTRICTS } from "@/lib/dire-dawa-districts";
import { requestWorkerAvatarChange } from "@/lib/actions/worker-avatar";
import { changeContractPin } from "@/lib/actions/contract-setup";
import { authClient } from "@/lib/auth/client";
import { useLanguage } from "@/context/LanguageContext";
import AiAssistPanel from "@/components/ai/AiAssistPanel";
import { sanitizeDigitsOnly, sanitizeTextOnlyInput } from "@/lib/input-validation";
import { ContractTermsLink } from "@/components/legal/ContractTermsModal";
import {
  User,
  Wrench,
  Landmark,
  Shield,
  Bell,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Camera,
  Eye,
  EyeOff,
  X,
  Plus,
  CreditCard,
  Lock,
  ChevronRight,
  ChevronDown,
  KeyRound,
  AlertCircle,
  ShieldCheck,
  UploadCloud,
  Globe,
  Compass,
  Check,
  RefreshCw,
  Smartphone,
} from "lucide-react";

interface Props {
  initialData: any;
  role: "client" | "worker";
}

interface ChapaBank {
  id?: number | string | null;
  code?: string | number | null;
  name?: string;
  swift?: string | null;
  acctLength?: number | null;
  acct_length?: number | null;
  isMobileMoney?: boolean;
  is_mobilemoney?: boolean | number | string | null;
  currency?: string;
}

type ReceivingMethod = "all" | "mobile_money" | "bank";

const MOBILE_MONEY_REGEX =
  /telebirr|cbe\s*birr|cbebirr|m-?pesa|ebirr|kacha|hello\s*cash|amole|awash\s*birr|mpesa/i;

function getBankNumericCode(bank: ChapaBank): string {
  const rawCode = bank.code !== undefined && bank.code !== null ? String(bank.code).trim() : "";
  if (/^\d+$/.test(rawCode)) return rawCode;
  const rawId = bank.id !== undefined && bank.id !== null ? String(bank.id).trim() : "";
  if (/^\d+$/.test(rawId)) return rawId;
  return "";
}

function isBankMobileMoney(bank: ChapaBank): boolean {
  if (bank.isMobileMoney === true || bank.is_mobilemoney === true || bank.is_mobilemoney === 1 || bank.is_mobilemoney === "1") {
    return true;
  }
  return MOBILE_MONEY_REGEX.test(String(bank.name || ""));
}

function resolveSectionParam(raw: string | null, role: "client" | "worker"): string {
  if (!raw) return "personal";
  if (raw === "payments") return role === "worker" ? "payout" : "personal";
  if (raw === "preferences") return "notifications";
  if (raw === "payout" && role !== "worker") return "personal";
  if (raw === "professional" && role !== "worker") return "personal";
  if (["personal", "professional", "payout", "security", "notifications"].includes(raw)) {
    return raw;
  }
  return "personal";
}

export default function SettingsContent({ initialData, role }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, language, setLanguage } = useLanguage();
  const [isPending, setIsPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [showFin, setShowFin] = useState(false);
  const [payoutStatus, setPayoutStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [payoutMessage, setPayoutMessage] = useState("");
  const [banks, setBanks] = useState<ChapaBank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [receivingMethod, setReceivingMethod] = useState<ReceivingMethod>(() => {
    const existingName = String(initialData.bank_name || "");
    if (!existingName) return "all";
    return MOBILE_MONEY_REGEX.test(existingName) ? "mobile_money" : "bank";
  });
  const [connectedSubaccount, setConnectedSubaccount] = useState<{
    id: string;
    bankName: string;
    accountNumber: string;
  } | null>(() =>
    initialData.chapa_subaccount_id
      ? {
          id: String(initialData.chapa_subaccount_id),
          bankName: String(initialData.bank_name || ""),
          accountNumber: String(initialData.bank_account || ""),
        }
      : null,
  );
  const [formData, setFormData] = useState({
    fullName: initialData.full_name || "",
    email: initialData.email || "",
    phone: initialData.phone || "",
    faydaFinNumber: "",
    faydaDocDataUrl: "",
    faydaDocName: "",
    bio: initialData.bio || "",
    skills: initialData.skills || [],
    gender: initialData.gender || "",
    dateOfBirth: initialData.date_of_birth ? new Date(initialData.date_of_birth).toISOString().split('T')[0] : "",
    district: initialData.district || "",
    hourlyRate: initialData.hourly_rate || 0,
    avatarUrl: initialData.avatar_url || "",
  });
  const [payoutForm, setPayoutForm] = useState({
    accountName: initialData.full_name || "",
    accountNumber: initialData.bank_account || "",
    bankCode: initialData.bank_code || "",
    bankName: initialData.bank_name || "",
  });

  const [activeSection, setActiveSection] = useState(() =>
    resolveSectionParam(searchParams.get("section"), role),
  );

  useEffect(() => {
    const sec = searchParams.get("section");
    if (sec) {
      setActiveSection(resolveSectionParam(sec, role));
    }
  }, [searchParams, role]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [avatarRequestStatus, setAvatarRequestStatus] = useState<string | null>(initialData.avatar_change_request_status || null);
  const [avatarRequestReason, setAvatarRequestReason] = useState<string>(initialData.avatar_change_request_reason || "");
  const hasChapaSubaccount = Boolean(connectedSubaccount?.id);
  const verificationReason = searchParams.get("reason");
  const [verificationStatus, setVerificationStatus] = useState(
    initialData.verification_status || (initialData.is_verified ? "approved" : "not_started")
  );
  const clientCanSubmitVerification = role === "client" && verificationStatus !== "approved" && verificationStatus !== "pending";

  // Security modals / panels
  const [activeSecurityPanel, setActiveSecurityPanel] = useState<"none" | "pin" | "password">("none");
  
  // PIN change state
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  // Password update state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccess(null);
    if (!/^\d{4}$/.test(newPin)) {
      setPinError(t("settings.pin.errDigits"));
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(t("settings.pin.errMismatch"));
      return;
    }
    setPinLoading(true);
    try {
      const res = await changeContractPin(currentPin, newPin, confirmPin);
      if (res.success) {
        setPinSuccess(res.message || t("settings.pin.success"));
        setCurrentPin("");
        setNewPin("");
        setConfirmPin("");
      } else {
        setPinError(res.error || t("settings.pin.errFailed"));
      }
    } catch {
      setPinError(t("settings.pin.errUnexpected"));
    } finally {
      setPinLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (newPassword.length < 8) {
      setPasswordError(t("settings.pass.errLen"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t("settings.pass.errMismatch"));
      return;
    }
    setPasswordLoading(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (error) {
        setPasswordError(error.message || t("settings.pass.errFailed"));
      } else {
        setPasswordSuccess(t("settings.pass.success"));
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (err: any) {
      setPasswordError(err?.message || t("settings.pass.errFailed"));
    } finally {
      setPasswordLoading(false);
    }
  };

  const loadBanks = async () => {
    if (role !== "worker") return;
    setBanksLoading(true);
    setBanksError("");

    try {
      const res = await fetch("/api/list-banks", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || t("settings.errLoadBanks"));
      }
      const bankList = Array.isArray(data.banks) ? (data.banks as ChapaBank[]) : [];
      setBanks(bankList);
    } catch (err) {
      setBanks([]);
      setBanksError(err instanceof Error ? err.message : t("settings.errLoadBanks"));
    } finally {
      setBanksLoading(false);
    }
  };

  useEffect(() => {
    if (role !== "worker") return;
    void loadBanks();
  }, [role]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setError(t("settings.errAvatarType"));
      input.value = "";
      return;
    }
    const maxAvatarSize = role === "worker" ? 250 * 1024 : 2 * 1024 * 1024;
    if (file.size > maxAvatarSize) {
      setError(role === "worker" ? t("settings.photo.errSizeWorker") : t("settings.errAvatarSize"));
      input.value = "";
      return;
    }

    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = await res.json();
      if (res.ok && data.url) {
        if (role === "worker") {
          const request = await requestWorkerAvatarChange(data.url);
          if (!request.success) {
            setError(request.error || t("settings.photo.errRequest"));
          } else {
            setAvatarRequestStatus("pending");
            setAvatarRequestReason("");
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3500);
          }
        } else {
          setFormData((prev: typeof formData) => ({ ...prev, avatarUrl: data.url }));
        }
      } else {
        setError(data.error || t("settings.errUploadFailed"));
      }
    } catch {
      setError(t("settings.errAvatarUploadFailed"));
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const handleFaydaDocumentUpload = async (file: File | null) => {
    if (!file) return;
    setVerificationError("");
    setError("");
    const prepared = await prepareFaydaDocumentUpload(file);
    if (!prepared.ok) {
      setError(prepared.error);
      setVerificationError(prepared.error);
      return;
    }
    setFormData((prev: typeof formData) => ({
      ...prev,
      faydaDocDataUrl: prepared.dataUrl,
      faydaDocName: prepared.fileName,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPending(true);
    setError("");
    setVerificationError("");
    setSuccess(false);

    try {
      const submitter = (e.nativeEvent as SubmitEvent).submitter;
      const isVerificationSubmit =
        submitter instanceof HTMLButtonElement &&
        submitter.name === "intent" &&
        submitter.value === "client-verification";
      const wantsClientVerification =
        role === "client" && (isVerificationSubmit || formData.faydaFinNumber || formData.faydaDocDataUrl);

      if (wantsClientVerification) {
        const showVerificationError = (message: string) => {
          setError(message);
          setVerificationError(message);
        };

        if (!clientCanSubmitVerification) {
          showVerificationError(t("settings.errVerificationBlocked"));
          return;
        }
        if (!formData.faydaFinNumber || !formData.faydaDocDataUrl) {
          showVerificationError(t("settings.errVerificationBoth"));
          return;
        }
        if (!/^\d{12}$/.test(formData.faydaFinNumber)) {
          showVerificationError(t("settings.errFinDigits"));
          return;
        }

        if (isVerificationSubmit) {
          const verifyRes = await submitClientIdentityVerification({
            faydaFinNumber: formData.faydaFinNumber,
            faydaDocDataUrl: formData.faydaDocDataUrl,
          });
          if (!verifyRes.success) {
            showVerificationError(verifyRes.error || t("settings.errVerificationSubmit"));
            return;
          }
          setVerificationStatus("pending");
          setSuccess(true);
          router.refresh();
          const returnTo = searchParams.get("returnTo");
          if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
            router.push(returnTo);
            return;
          }
          setTimeout(() => setSuccess(false), 3000);
          return;
        }
      }

      const res = await updateProfile(formData);
      if (res.success) {
        setSuccess(true);
        const returnTo = searchParams.get("returnTo");
        if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
          router.push(returnTo);
          return;
        }
        setTimeout(() => setSuccess(false), 3000);
      } else {
        setError(res.error || t("settings.errUpdateFailed"));
        if (wantsClientVerification) {
          setVerificationError(res.error || t("settings.errVerificationSubmit"));
        }
      }
    } catch (err) {
      setError(t("settings.errUnexpected"));
    } finally {
      setIsPending(false);
    }
  };

  const filteredBanks = banks.filter((bank) => {
    if (receivingMethod === "all") return true;
    const mobile = isBankMobileMoney(bank);
    return receivingMethod === "mobile_money" ? mobile : !mobile;
  });
  const selectedBank = banks.find((bank) => getBankNumericCode(bank) === payoutForm.bankCode) || null;
  const selectedBankAcctLength = selectedBank ? (selectedBank.acctLength ?? selectedBank.acct_length ?? null) : null;

  const handleReceivingMethodChange = (nextMethod: ReceivingMethod) => {
    setReceivingMethod(nextMethod);
    setPayoutMessage("");
    const nextFiltered = banks.filter((bank) => {
      if (nextMethod === "all") return true;
      const mobile = isBankMobileMoney(bank);
      return nextMethod === "mobile_money" ? mobile : !mobile;
    });
    const stillValid = nextFiltered.some((bank) => getBankNumericCode(bank) === payoutForm.bankCode);
    if (!stillValid) {
      if (nextFiltered.length === 1) {
        const onlyBank = nextFiltered[0];
        setPayoutForm((prev) => ({
          ...prev,
          bankCode: getBankNumericCode(onlyBank),
          bankName: onlyBank.name || "",
        }));
      } else {
        setPayoutForm((prev) => ({
          ...prev,
          bankCode: "",
          bankName: "",
        }));
      }
    }
  };

  const handleCreateSubaccount = async () => {
    if (hasChapaSubaccount || payoutStatus === "loading") return;

    setPayoutStatus("loading");
    setPayoutMessage("");

    try {
      const resolvedBankName = selectedBank?.name || payoutForm.bankName;
      const res = await fetch("/api/create-subaccount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workerId: initialData.user_id,
          accountName: payoutForm.accountName,
          accountNumber: payoutForm.accountNumber,
          bankCode: payoutForm.bankCode,
          bankName: resolvedBankName,
          splitType: "percentage",
          splitValue: 0.05,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || t("settings.errCreateSubaccount"));
      }

      setConnectedSubaccount({
        id: String(data.subaccountId || ""),
        bankName: resolvedBankName,
        accountNumber: payoutForm.accountNumber,
      });
      setPayoutStatus("success");
      setPayoutMessage(data.message || t("settings.payoutConnected"));
      router.refresh();
    } catch (err) {
      setPayoutStatus("error");
      setPayoutMessage(err instanceof Error ? err.message : t("settings.errCreateSubaccount"));
    }
  };

  const sections = [
    { id: "personal", label: t("settings.section.personalInfo"), icon: User },
    ...(role === "worker" ? [{ id: "professional", label: t("settings.section.professional"), icon: Wrench }] : []),
    ...(role === "worker" ? [{ id: "payout", label: t("settings.section.payout"), icon: Landmark }] : []),
    { id: "security", label: t("settings.section.security"), icon: Shield },
    { id: "notifications", label: t("settings.section.preferences") || "Preferences & Language", icon: Globe },
  ];

  return (
    <div className="flex flex-col gap-6 sm:gap-8 pb-10 sm:pb-14 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* ── Page Header ── */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
           <button 
             type="button"
             onClick={() => router.back()} 
             className="w-10 h-10 flex items-center justify-center bg-background-secondary-default hover:bg-background-tertiary-default text-text-primary rounded-full border border-border-button-default transition-all active:scale-90 cursor-pointer shadow-sm"
             aria-label={t("settings.backAria")}
           >
              <ArrowLeft className="h-4 w-4" />
           </button>
           <div className="flex items-center gap-2">
             <button
               type="button"
               onClick={() => router.push(`/${role}/profile`)}
               className="px-4 py-2 rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-tertiary-default text-xs font-bold text-text-primary transition cursor-pointer"
             >
               View Profile
             </button>
             {(activeSection === "personal" || activeSection === "professional") && (
               <button 
                 form="settings-form"
                 type="submit"
                 disabled={isPending}
                 className={`px-5 sm:px-7 py-2.5 rounded-full text-xs font-black uppercase tracking-wider transition-all active:scale-95 flex items-center gap-2 cursor-pointer shadow-md ${
                   success 
                     ? "bg-emerald-600 text-white" 
                     : "bg-[#134e27] hover:bg-[#1a6834] text-[#a4fe47] shadow-[0_4px_16px_rgba(19,78,39,0.3)]"
                 }`}
               >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : success ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    t("settings.saveChanges")
                  )}
               </button>
             )}
           </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-text-primary tracking-tight">
            {t("settings.titleProfile")}{" "}
            <span className="text-[#45BA50] italic">{t("settings.titleSettings")}</span>
          </h1>
          <span className="rounded-full border border-[#45BA50]/30 bg-[#45BA50]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
            Updating Mode
          </span>
        </div>
        {verificationReason && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm font-semibold text-text-primary">
            {verificationReason}
          </div>
        )}
      </header>

      {/* ── Main Layout ── */}
      <div className="flex flex-col lg:flex-row gap-6 sm:gap-8">
        
        {/* Navigation Sidebar (Desktop) / Horizontal Scrollable Tabs (Mobile) */}
        <aside className="lg:w-64 flex lg:flex-col overflow-x-auto no-scrollbar gap-1.5 sm:gap-2 lg:sticky lg:top-24 h-fit pb-1">
           {sections.map(s => {
             const Icon = s.icon;
             const isSelected = activeSection === s.id;
             return (
               <button 
                 key={s.id}
                 type="button"
                 onClick={() => setActiveSection(s.id)}
                 className={`flex items-center gap-2.5 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                   isSelected 
                    ? "bg-[#134e27] text-[#a4fe47] shadow-lg shadow-[#134e27]/25 border border-[#45BA50]/40" 
                    : "bg-background-secondary-default text-text-secondary hover:bg-background-tertiary-default hover:text-text-primary border border-border-button-default"
                 }`}
               >
                 <Icon className="h-4 w-4 shrink-0" />
                 <span className="truncate">{s.label}</span>
               </button>
             );
           })}
        </aside>

        {/* Content Area */}
        <div className="flex-grow max-w-2xl min-w-0">
          <form id="settings-form" onSubmit={handleSave} className="space-y-12">
            
            <AnimatePresence mode="wait">
              {activeSection === "personal" && (
                <motion.section 
                  key="personal"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  {/* Avatar Upload & Verification Request Card */}
                  <div className="p-6 sm:p-8 rounded-3xl border border-border-button-default bg-background-primary-default space-y-6">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                      <div 
                        className={`relative group shrink-0 ${role === "worker" || !initialData.is_verified ? "cursor-pointer" : "cursor-default"}`} 
                        onClick={() => !(role === "worker" && avatarRequestStatus === "pending") && (role === "worker" || !initialData.is_verified) && !uploading && fileInputRef.current?.click()}
                      >
                         <div className={`w-28 h-28 rounded-3xl border-4 shadow-xl flex items-center justify-center overflow-hidden transition-all ${
                           initialData.is_verified ? "bg-[#134e27]/10 border-[#45BA50]" : "bg-background-secondary-default border-border-button-default"
                         }`}>
                            {formData.avatarUrl ? (
                              <img src={formData.avatarUrl} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-4xl font-black text-[#45BA50]">{formData.fullName.charAt(0) || "U"}</span>
                            )}
                         </div>
                         {(role === "worker" || !initialData.is_verified) && avatarRequestStatus !== "pending" && !uploading && (
                           <div className="absolute inset-0 bg-black/40 rounded-3xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Camera className="h-6 w-6 text-white" />
                           </div>
                         )}
                         {uploading && (
                           <div className="absolute inset-0 bg-black/60 rounded-3xl flex items-center justify-center">
                              <div className="w-7 h-7 border-2 border-white border-t-transparent rounded-full animate-spin" />
                           </div>
                         )}
                         {initialData.is_verified && (
                           <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-[#134e27] text-[#a4fe47] rounded-full border-2 border-background-primary-default flex items-center justify-center shadow-lg">
                              <CheckCircle2 className="h-4 w-4" />
                           </div>
                         )}
                         <input
                           type="file"
                           ref={fileInputRef}
                           className="hidden"
                           accept="image/png,image/jpeg,image/webp"
                           disabled={role === "worker" && avatarRequestStatus === "pending"}
                           onClick={(event) => event.stopPropagation()}
                           onChange={handleAvatarUpload}
                         />
                      </div>

                      <div className="flex-1 min-w-0 text-center sm:text-left space-y-3">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                          <h3 className="text-sm font-black text-text-primary uppercase tracking-wider">
                            {role === "worker" ? t("settings.photo.workerTitle") : t("settings.photo.clientTitle")}
                          </h3>
                          {avatarRequestStatus === "pending" && (
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-500 border border-amber-500/20">
                              {t("settings.photo.pendingBadge")}
                            </span>
                          )}
                          {avatarRequestStatus === "approved" && (
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                              {t("settings.photo.approvedBadge")}
                            </span>
                          )}
                          {avatarRequestStatus === "rejected" && (
                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-destructive/10 text-destructive border border-destructive/20">
                              {t("settings.photo.rejectedBadge")}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-text-secondary leading-relaxed">
                          {role === "worker"
                            ? t("settings.photo.workerDesc")
                            : t("settings.photo.clientDesc")}
                        </p>

                        {avatarRequestStatus === "rejected" && (
                          <div className="p-3 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold">
                            {t("settings.photo.rejectionLabel")} {avatarRequestReason || t("settings.photo.rejectionFallback")}
                          </div>
                        )}

                        <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-3">
                          <button
                            type="button"
                            disabled={uploading || (role === "worker" && avatarRequestStatus === "pending")}
                            onClick={() => fileInputRef.current?.click()}
                            className="h-10 px-5 rounded-2xl bg-background-secondary-default hover:bg-background-tertiary-default text-text-primary text-xs font-black uppercase tracking-wider border border-border-button-default transition active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Camera className="h-3.5 w-3.5 text-[#45BA50]" />
                            <span>{avatarRequestStatus === "pending" ? t("settings.photo.btnPending") : t("settings.photo.btnRequest")}</span>
                          </button>
                          <span className="text-[10px] text-text-tertiary">
                            {t("settings.photo.formatHint")}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2 relative">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.fullName")}</label>
                       <input 
                         type="text" 
                         value={formData.fullName}
                         onChange={e => setFormData({...formData, fullName: sanitizeTextOnlyInput(e.target.value, 120)})}
                         disabled={initialData.is_verified}
                         className={`w-full h-14 border rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm text-text-primary ${
                           initialData.is_verified 
                            ? "bg-background-secondary-default border-border-button-default opacity-80 cursor-not-allowed" 
                            : "bg-background-primary-default border-border-button-default"
                         }`}
                       />
                       {initialData.is_verified && (
                         <CheckCircle2 className="absolute right-4 top-[42px] text-[#45BA50] h-4 w-4" />
                       )}
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.phoneNumber")}</label>
                       <input 
                         type="text" 
                         inputMode="numeric"
                         maxLength={12}
                         value={formData.phone}
                         onChange={e => setFormData({...formData, phone: sanitizeDigitsOnly(e.target.value, 12)})}
                         className="w-full h-14 bg-background-primary-default border border-border-button-default rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm text-text-primary"
                       />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.faydaFin")}</label>
                       <div className="relative">
                         <input
                           type={initialData.is_verified || showFin ? "text" : "password"}
                           inputMode="numeric"
                           autoComplete="off"
                           maxLength={12}
                           value={initialData.is_verified ? initialData.masked_fin || "" : formData.faydaFinNumber}
                           onChange={e => {
                             setVerificationError("");
                             setFormData({...formData, faydaFinNumber: e.target.value.replace(/\D/g, "").slice(0, 12)});
                           }}
                           disabled={initialData.is_verified || (role === "client" && !clientCanSubmitVerification)}
                           placeholder={initialData.is_verified ? initialData.masked_fin || t("settings.notRecorded") : t("verification.resubmit.fin_placeholder")}
                           className={`w-full h-14 border rounded-2xl pl-6 pr-14 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm text-text-primary ${
                             initialData.is_verified
                              ? "bg-background-secondary-default border-border-button-default opacity-80 cursor-not-allowed"
                              : "bg-background-primary-default border-border-button-default"
                           }`}
                         />
                         {!initialData.is_verified && clientCanSubmitVerification && (
                           <button
                             type="button"
                             onClick={() => setShowFin((value) => !value)}
                             aria-label={showFin ? t("settings.hideFin") : t("settings.showFin")}
                             title={showFin ? t("settings.hideFin") : t("settings.showFin")}
                             className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-text-secondary transition-colors hover:bg-background-secondary-default hover:text-text-primary cursor-pointer"
                           >
                             {showFin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                           </button>
                         )}
                       </div>
                    </div>
                    {role === "client" && (
                      <div className="space-y-3 md:col-span-2 rounded-2xl border border-border-button-default bg-background-secondary-default/50 p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-black uppercase tracking-widest text-text-primary">{t("settings.faydaVerification")}</p>
                            <p className="mt-1 text-xs leading-5 text-text-secondary">
                              {t("settings.faydaVerificationDesc")}
                            </p>
                            {verificationStatus === "pending" && (
                              <p className="mt-2 text-xs font-bold text-amber-500">{t("settings.pendingVerification")}</p>
                            )}
                            {(verificationStatus === "rejected" || verificationStatus === "resubmission_requested") && (
                              <p className="mt-2 text-xs font-bold text-rose-500">
                                {t("settings.rejected")}{initialData.verification_reason ? `: ${initialData.verification_reason}` : ""}
                              </p>
                            )}
                            {verificationStatus === "revoked" && (
                              <p className="mt-2 text-xs font-bold text-rose-500">
                                {t("settings.revoked")}{initialData.verification_reason ? `: ${initialData.verification_reason}` : ""}
                              </p>
                            )}
                            {verificationStatus === "approved" && (
                              <p className="mt-2 text-xs font-bold text-[#45BA50]">{t("settings.approvedMaskedFin")} {initialData.masked_fin || t("settings.recorded")}</p>
                            )}
                          </div>
                          <span className="rounded-full border border-border-button-default px-3 py-1 text-[10px] font-black uppercase tracking-widest text-text-secondary">
                            {verificationStatus === "incomplete" || verificationStatus === "not_started"
                              ? t("settings.notStarted")
                              : t(`verification.status.${verificationStatus}` as any)}
                          </span>
                        </div>

                        {clientCanSubmitVerification && (
                          <div className="space-y-3">
                            <label className="flex h-12 cursor-pointer items-center justify-center rounded-2xl border border-dashed border-border-button-default bg-background-primary-default px-4 text-xs font-bold text-text-secondary hover:border-[#45BA50]/50 transition-colors">
                              <input
                                type="file"
                                className="hidden"
                                accept="image/png,image/jpeg,image/webp,application/pdf"
                                onChange={(event) => {
                                  void handleFaydaDocumentUpload(event.target.files?.[0] || null);
                                  event.target.value = "";
                                }}
                              />
                              {formData.faydaDocName || t("settings.uploadFaydaDoc")}
                            </label>
                            <button
                              type="submit"
                              name="intent"
                              value="client-verification"
                              disabled={isPending}
                              className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#134e27] hover:bg-[#1a6834] px-4 text-xs font-black uppercase tracking-widest text-[#a4fe47] transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer shadow-md"
                            >
                              {isPending ? t("verification.resubmit.submitting") : t("settings.submitVerification")}
                            </button>
                            {verificationError && (
                              <p className="rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs font-bold text-rose-500">
                                {verificationError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.emailAddress")}</label>
                       <input 
                         type="email" 
                         value={formData.email}
                         onChange={e => setFormData({...formData, email: e.target.value})}
                         className="w-full h-14 bg-background-primary-default border border-border-button-default rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm text-text-primary"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.gender")}</label>
                       <select 
                         value={formData.gender}
                         onChange={e => setFormData({...formData, gender: e.target.value})}
                         className="w-full h-14 bg-background-primary-default border border-border-button-default rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm text-text-primary appearance-none cursor-pointer"
                       >
                          <option value="">{t("settings.selectGender")}</option>
                          <option value="male">{t("settings.genderMale")}</option>
                          <option value="female">{t("settings.genderFemale")}</option>
                          <option value="other">{t("settings.genderOther")}</option>
                       </select>
                    </div>
                  </div>
                </motion.section>
              )}

              {activeSection === "professional" && role === "worker" && (
                <motion.section 
                  key="professional"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <AiAssistPanel
                    mode="profile"
                    initialText={formData.bio}
                    onApplyProfileDraft={(draft) =>
                      setFormData({
                        ...formData,
                        bio: draft.bio,
                        skills: Array.from(new Set([...(formData.skills || []), ...draft.skills])),
                      })
                    }
                  />
                  <div className="space-y-2">
                     <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.professionalBio")}</label>
                     <textarea 
                       rows={4}
                       value={formData.bio}
                       onChange={e => setFormData({...formData, bio: e.target.value})}
                       className="w-full bg-background-primary-default border border-border-button-default rounded-[2rem] p-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-medium text-sm leading-relaxed"
                       placeholder={t("settings.professionalBioPlaceholder")}
                     />
                  </div>

                  <div className="space-y-4">
                     <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.serviceSkills")}</label>
                     <div className="flex flex-wrap gap-2">
                        {formData.skills.map((s: string, i: number) => (
                          <span key={i} className="px-5 py-2.5 bg-[#134e27]/20 text-[#45BA50] border border-[#45BA50]/30 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                             {s}
                             <button type="button" onClick={() => setFormData({...formData, skills: formData.skills.filter((_: string, idx: number) => idx !== i)})}>
                                <X className="h-3.5 w-3.5" />
                             </button>
                          </span>
                        ))}
                        <button type="button" className="px-5 py-2.5 bg-background-tertiary-default border border-border-button-default rounded-2xl text-[10px] font-black uppercase tracking-widest text-text-secondary flex items-center gap-2 hover:bg-[#134e27]/15 hover:text-[#45BA50] transition-all cursor-pointer">
                           <Plus className="h-3.5 w-3.5" />
                           {t("settings.addSkill")}
                        </button>
                     </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.hourlyRate")}</label>
                       <input 
                         type="text" 
                         inputMode="numeric"
                         value={formData.hourlyRate}
                         onChange={e => setFormData({...formData, hourlyRate: Number(sanitizeDigitsOnly(e.target.value, 7) || 0)})}
                         className="w-full h-14 bg-background-primary-default border border-border-button-default rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary ml-4">{t("settings.districtArea")}</label>
                       <input 
                         type="text" 
                         list="dire-dawa-districts"
                         value={formData.district}
                         onChange={e => setFormData({...formData, district: e.target.value})}
                         className="w-full h-14 bg-background-primary-default border border-border-button-default rounded-2xl px-6 focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] outline-none transition-all font-bold text-sm"
                       />
                       <datalist id="dire-dawa-districts">
                         {DIRE_DAWA_DISTRICTS.map((district) => (
                           <option key={district} value={district} />
                         ))}
                       </datalist>
                    </div>
                  </div>
                </motion.section>
              )}

              {activeSection === "payout" && role === "worker" && (
                <motion.section
                  key="payout"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="rounded-[2rem] border border-border-button-default bg-background-secondary-default/50 p-6">
                    <div className="flex items-start gap-4">
                      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                        hasChapaSubaccount ? "bg-[#134e27]/20 text-[#45BA50]" : "bg-background-tertiary-default text-text-secondary"
                      }`}>
                        {hasChapaSubaccount ? (
                          <CheckCircle2 className="h-6 w-6" />
                        ) : (
                          <Landmark className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-black uppercase tracking-widest text-text-primary">
                          {t("settings.chapaPayoutAccount")}
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-text-secondary">
                          {hasChapaSubaccount
                            ? t("settings.chapaConnectedDesc")
                            : t("settings.chapaConnectDesc")}
                        </p>
                        {hasChapaSubaccount && connectedSubaccount && (
                          <div className="mt-3 space-y-1 text-xs">
                            {connectedSubaccount.bankName && (
                              <p className="font-bold text-text-primary">
                                {connectedSubaccount.bankName}
                                {connectedSubaccount.accountNumber
                                  ? ` • ••••${connectedSubaccount.accountNumber.slice(-4)}`
                                  : ""}
                              </p>
                            )}
                            <p className="truncate font-mono text-[11px] text-[#45BA50]">
                              {connectedSubaccount.id}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {!hasChapaSubaccount && (
                    <div className="space-y-6">
                      {/* Receiving Method Selector */}
                      <div className="space-y-2.5">
                        <label className="ml-1 text-[10px] font-black uppercase tracking-widest text-text-secondary">
                          Receiving Method
                        </label>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {[
                            {
                              id: "all" as const,
                              label: "All Methods",
                              hint: `${banks.length} options`,
                              icon: CreditCard,
                            },
                            {
                              id: "mobile_money" as const,
                              label: "Mobile Money",
                              hint: "Telebirr, CBEBirr, M-Pesa",
                              icon: Smartphone,
                            },
                            {
                              id: "bank" as const,
                              label: "Bank Account",
                              hint: "CBE, Awash, Dashen...",
                              icon: Landmark,
                            },
                          ].map((method) => {
                            const Icon = method.icon;
                            const active = receivingMethod === method.id;
                            return (
                              <button
                                key={method.id}
                                type="button"
                                onClick={() => handleReceivingMethodChange(method.id)}
                                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                                  active
                                    ? "border-[#45BA50] bg-[#134e27]/15 text-text-primary shadow-sm"
                                    : "border-border-button-default bg-background-primary-default text-text-secondary hover:bg-background-secondary-default hover:text-text-primary"
                                }`}
                              >
                                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  active ? "bg-[#134e27] text-[#a4fe47]" : "bg-background-secondary-default text-text-secondary"
                                }`}>
                                  <Icon className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold truncate">{method.label}</p>
                                  <p className="text-[10px] text-text-secondary truncate">{method.hint}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bank / Wallet Selector */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <label className="text-[10px] font-black uppercase tracking-widest text-text-secondary">
                            {receivingMethod === "mobile_money" ? "Mobile Wallet Provider" : t("settings.bank")}
                          </label>
                          <button
                            type="button"
                            onClick={() => void loadBanks()}
                            disabled={banksLoading}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#45BA50] hover:underline disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className={`h-3 w-3 ${banksLoading ? "animate-spin" : ""}`} />
                            {banksLoading ? t("settings.loadingBanks") : "Reload list"}
                          </button>
                        </div>
                        <div className="relative">
                          <select
                            value={payoutForm.bankCode}
                            onChange={(e) => {
                              const nextSelected = banks.find((bank) => getBankNumericCode(bank) === e.target.value);
                              setPayoutForm({
                                ...payoutForm,
                                bankCode: e.target.value,
                                bankName: nextSelected?.name || "",
                              });
                            }}
                            disabled={banksLoading || filteredBanks.length === 0}
                            className="h-14 w-full appearance-none rounded-2xl border border-border-button-default bg-background-primary-default pl-6 pr-12 text-sm font-bold text-text-primary outline-none transition-all focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50] disabled:opacity-60 cursor-pointer"
                          >
                            <option value="">
                              {banksLoading
                                ? t("settings.loadingBanks")
                                : filteredBanks.length === 0
                                  ? banksError
                                    ? "Bank directory unavailable — click Reload list"
                                    : "No providers in this receiving method"
                                  : t("settings.selectBank")}
                            </option>
                            {filteredBanks.map((bank) => {
                              const code = getBankNumericCode(bank);
                              if (!code) return null;

                              return (
                                <option key={code} value={code}>
                                  {bank.name || code}{isBankMobileMoney(bank) ? " (Mobile Money)" : ""}
                                </option>
                              );
                            })}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
                        </div>

                        {banksError && (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs font-semibold text-rose-500">
                            <span>{banksError}</span>
                            <button
                              type="button"
                              onClick={() => void loadBanks()}
                              className="shrink-0 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              Retry
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                        <div className="space-y-2">
                          <label className="ml-4 text-[10px] font-black uppercase tracking-widest text-text-secondary">
                            {t("settings.accountName")}
                          </label>
                          <input
                            type="text"
                            value={payoutForm.accountName}
                            onChange={(e) => setPayoutForm({ ...payoutForm, accountName: e.target.value })}
                            placeholder="Full legal account holder name"
                            className="h-14 w-full rounded-2xl border border-border-button-default bg-background-primary-default px-6 text-sm font-bold outline-none transition-all focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50]"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="ml-4 text-[10px] font-black uppercase tracking-widest text-text-secondary">
                            {receivingMethod === "mobile_money" || (selectedBank && isBankMobileMoney(selectedBank))
                              ? "Wallet / Phone Number"
                              : t("settings.accountNumber")}
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={payoutForm.accountNumber}
                            onChange={(e) => setPayoutForm({ ...payoutForm, accountNumber: e.target.value.replace(/\s+/g, "") })}
                            placeholder={
                              receivingMethod === "mobile_money" || (selectedBank && isBankMobileMoney(selectedBank))
                                ? "e.g. 0912345678"
                                : "e.g. 1000123456789"
                            }
                            className="h-14 w-full rounded-2xl border border-border-button-default bg-background-primary-default px-6 text-sm font-bold outline-none transition-all focus:ring-2 focus:ring-[#45BA50]/20 focus:border-[#45BA50]"
                          />
                          {selectedBankAcctLength && (
                            <p className="ml-4 text-[11px] text-text-secondary">
                              Expected account/wallet length: {selectedBankAcctLength} digits
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleCreateSubaccount}
                        disabled={payoutStatus === "loading" || !payoutForm.accountName.trim() || !payoutForm.accountNumber.trim() || !payoutForm.bankCode}
                        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#134e27] hover:bg-[#1a6834] px-6 text-xs font-black uppercase tracking-widest text-[#a4fe47] transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer shadow-md"
                      >
                        {payoutStatus === "loading" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CreditCard className="h-4 w-4" />
                        )}
                        {payoutStatus === "loading" ? t("settings.connecting") : t("settings.connectChapaPayout")}
                      </button>
                    </div>
                  )}

                  {payoutMessage && (
                    <div className={`rounded-2xl border p-4 text-center text-xs font-bold ${
                      payoutStatus === "error"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
                        : "border-[#45BA50]/30 bg-[#134e27]/20 text-[#45BA50]"
                    }`}>
                      {payoutMessage}
                    </div>
                  )}
                </motion.section>
              )}

              {activeSection === "security" && (
                <motion.section 
                  key="security"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="p-8 bg-background-secondary-default/50 border border-border-button-default rounded-[3rem] space-y-6">
                     <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-[#134e27]/20 text-[#45BA50] rounded-2xl flex items-center justify-center">
                           <Lock className="h-5 w-5" />
                        </div>
                        <div>
                           <h3 className="text-sm font-black text-text-primary uppercase tracking-widest">{t("settings.accountSecurity")}</h3>
                           <p className="text-xs text-text-secondary opacity-60">{t("settings.manageCredentials")}</p>
                        </div>
                     </div>
                     
                     <div className="flex flex-col gap-4">
                        {/* Change Contract PIN */}
                        <div className="rounded-2xl border border-border-button-default bg-background-primary-default overflow-hidden transition-all">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSecurityPanel(activeSecurityPanel === "pin" ? "none" : "pin");
                              setPinError(null);
                              setPinSuccess(null);
                            }}
                            className="w-full h-16 flex items-center justify-between px-6 hover:bg-background-secondary-default/40 transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <KeyRound className="h-4 w-4 text-amber-500" />
                              <div className="text-left">
                                <span className="text-xs font-bold text-text-primary uppercase tracking-widest block">{t("settings.changePin")}</span>
                                <span className="text-[10px] text-text-secondary opacity-60">{t("settings.pin.subtitle")}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-amber-500/80 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20">{t("settings.pin.badge")}</span>
                              {activeSecurityPanel === "pin" ? (
                                <ChevronDown className="h-4 w-4 text-[#45BA50] transition-transform" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-text-secondary group-hover:text-[#45BA50] transition-transform" />
                              )}
                            </div>
                          </button>

                          {activeSecurityPanel === "pin" && (
                            <form onSubmit={handlePinSubmit} className="p-6 border-t border-border-button-default bg-background-secondary-default/50 space-y-4 animate-in fade-in duration-200">
                              <div className="space-y-2">
                                <p className="text-xs text-text-secondary leading-relaxed">
                                  {t("settings.pin.desc")}
                                </p>
                                <ContractTermsLink />
                              </div>

                              {pinError && (
                                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center gap-2">
                                  <AlertCircle className="h-4 w-4 shrink-0" />
                                  <span>{pinError}</span>
                                </div>
                              )}

                              {pinSuccess && (
                                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  <span>{pinSuccess}</span>
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pin.currentLabel")}</label>
                                  <input
                                    type="password"
                                    maxLength={4}
                                    placeholder="••••"
                                    value={currentPin}
                                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                                    className="w-full h-11 px-4 text-center font-mono text-base tracking-widest rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pin.newLabel")}</label>
                                  <input
                                    type="password"
                                    required
                                    maxLength={4}
                                    placeholder="••••"
                                    value={newPin}
                                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                                    className="w-full h-11 px-4 text-center font-mono text-base tracking-widest rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pin.confirmLabel")}</label>
                                  <input
                                    type="password"
                                    required
                                    maxLength={4}
                                    placeholder="••••"
                                    value={confirmPin}
                                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                                    className="w-full h-11 px-4 text-center font-mono text-base tracking-widest rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end gap-3 pt-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveSecurityPanel("none")}
                                  className="h-10 px-4 rounded-xl border border-border-button-default text-xs font-bold text-text-primary hover:bg-background-secondary-default transition"
                                >
                                  {t("settings.cancel")}
                                </button>
                                <button
                                  type="submit"
                                  disabled={pinLoading || newPin.length !== 4 || confirmPin.length !== 4}
                                  className="h-10 px-5 rounded-xl bg-[#134e27] text-[#a4fe47] text-xs font-black uppercase tracking-wider hover:opacity-90 active:scale-95 transition disabled:opacity-50 flex items-center gap-2"
                                >
                                  {pinLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                  <span>{t("settings.pin.updateBtn")}</span>
                                </button>
                              </div>
                            </form>
                          )}
                        </div>

                        {/* Update Account Password */}
                        <div className="rounded-2xl border border-border-button-default bg-background-primary-default overflow-hidden transition-all">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSecurityPanel(activeSecurityPanel === "password" ? "none" : "password");
                              setPasswordError(null);
                              setPasswordSuccess(null);
                            }}
                            className="w-full h-16 flex items-center justify-between px-6 hover:bg-background-secondary-default/40 transition-all group"
                          >
                            <div className="flex items-center gap-3">
                              <Lock className="h-4 w-4 text-[#45BA50]" />
                              <div className="text-left">
                                <span className="text-xs font-bold text-text-primary uppercase tracking-widest block">{t("settings.updatePassword")}</span>
                                <span className="text-[10px] text-text-secondary opacity-60">{t("settings.pass.subtitle")}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-[#45BA50] bg-[#134e27]/20 px-2.5 py-0.5 rounded-full border border-[#45BA50]/30">{t("settings.pass.badge")}</span>
                              {activeSecurityPanel === "password" ? (
                                <ChevronDown className="h-4 w-4 text-[#45BA50] transition-transform" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-text-secondary group-hover:text-[#45BA50] transition-transform" />
                              )}
                            </div>
                          </button>

                          {activeSecurityPanel === "password" && (
                            <form onSubmit={handlePasswordSubmit} className="p-6 border-t border-border-button-default bg-background-secondary-default/50 space-y-4 animate-in fade-in duration-200">
                              <p className="text-xs text-text-secondary leading-relaxed">
                                {t("settings.pass.desc")}
                              </p>

                              {passwordError && (
                                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center gap-2">
                                  <AlertCircle className="h-4 w-4 shrink-0" />
                                  <span>{passwordError}</span>
                                </div>
                              )}

                              {passwordSuccess && (
                                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  <span>{passwordSuccess}</span>
                                </div>
                              )}

                              <div className="space-y-3">
                                <div>
                                  <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pass.currentLabel")}</label>
                                  <input
                                    type="password"
                                    required
                                    placeholder={t("settings.pass.currentPlaceholder")}
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className="w-full h-11 px-4 text-xs font-medium rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                  />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pass.newLabel")}</label>
                                    <input
                                      type="password"
                                      required
                                      minLength={8}
                                      placeholder="••••••••"
                                      value={newPassword}
                                      onChange={(e) => setNewPassword(e.target.value)}
                                      className="w-full h-11 px-4 text-xs font-medium rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[10px] font-black uppercase tracking-wider text-text-secondary block mb-1.5 opacity-70">{t("settings.pass.confirmLabel")}</label>
                                    <input
                                      type="password"
                                      required
                                      minLength={8}
                                      placeholder="••••••••"
                                      value={confirmPassword}
                                      onChange={(e) => setConfirmPassword(e.target.value)}
                                      className="w-full h-11 px-4 text-xs font-medium rounded-xl border border-border-button-default bg-background-primary-default text-text-primary outline-none focus:border-[#45BA50] transition"
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="flex justify-end gap-3 pt-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveSecurityPanel("none")}
                                  className="h-10 px-4 rounded-xl border border-border-button-default text-xs font-bold text-text-primary hover:bg-background-secondary-default transition"
                                >
                                  {t("settings.cancel")}
                                </button>
                                <button
                                  type="submit"
                                  disabled={passwordLoading || newPassword.length < 8 || confirmPassword.length < 8}
                                  className="h-10 px-5 rounded-xl bg-[#134e27] text-[#a4fe47] text-xs font-black uppercase tracking-wider hover:opacity-90 active:scale-95 transition disabled:opacity-50 flex items-center gap-2"
                                >
                                  {passwordLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                  <span>{t("settings.pass.updateBtn")}</span>
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                     </div>
                  </div>

                  <div className="p-6 sm:p-8 bg-rose-500/10 border border-rose-500/30 rounded-[2rem] space-y-4">
                     <div className="flex flex-wrap items-center justify-between gap-4">
                       <div className="space-y-1">
                          <h3 className="text-sm font-black text-rose-500 uppercase tracking-widest">{t("settings.dangerZone")}</h3>
                          <p className="text-xs text-rose-500 opacity-75">{t("settings.deleteAccountDesc")}</p>
                       </div>
                       <button
                         type="button"
                         onClick={() => {
                           setShowDeleteConfirm((v) => !v);
                           setDeleteError("");
                           setDeleteConfirmText("");
                         }}
                         className="px-6 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest active:scale-95 transition-all cursor-pointer"
                       >
                          {showDeleteConfirm ? t("settings.cancel") : t("settings.deleteAccount")}
                       </button>
                     </div>

                     {showDeleteConfirm && (
                       <div className="rounded-2xl border border-rose-500/30 bg-background-primary-default p-4 space-y-3">
                         <p className="text-xs font-semibold text-text-primary">
                           Accounts with active jobs, active contracts, pending payments, or open disputes cannot be closed. Type <span className="font-mono font-black">DELETE</span> to permanently close your account.
                         </p>
                         {deleteError && (
                           <p className="text-xs font-semibold text-rose-500">{deleteError}</p>
                         )}
                         <div className="flex flex-wrap items-center gap-2">
                           <input
                             type="text"
                             value={deleteConfirmText}
                             onChange={(e) => setDeleteConfirmText(e.target.value)}
                             placeholder="Type DELETE"
                             className="h-10 flex-1 min-w-[160px] rounded-xl border border-border-button-default bg-background-secondary-default px-3.5 text-xs font-mono text-text-primary outline-none focus:border-rose-500"
                           />
                           <button
                             type="button"
                             disabled={isDeletingAccount || deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                             onClick={async () => {
                               setDeleteError("");
                               setIsDeletingAccount(true);
                               const res = await deleteMyAccount(deleteConfirmText);
                               if (!res.success) {
                                 setDeleteError(res.error || "Could not close account.");
                                 setIsDeletingAccount(false);
                                 return;
                               }
                               handleAppSignOut();
                             }}
                             className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                           >
                             {isDeletingAccount ? "Closing..." : "Confirm Close Account"}
                           </button>
                         </div>
                       </div>
                     )}
                  </div>
                </motion.section>
              )}

              {activeSection === "notifications" && (
                <motion.section 
                  key="notifications"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  {/* 1. Language Selection Cards */}
                  <div className="p-5 sm:p-7 rounded-3xl border border-border-button-default bg-background-primary-default shadow-sm space-y-4">
                     <div className="flex items-center gap-2">
                       <Globe className="w-5 h-5 text-[#45BA50]" />
                       <h3 className="text-sm font-black text-text-primary tracking-tight">{t("footer.language") || "Language Preference"}</h3>
                     </div>
                     <p className="text-xs text-text-secondary">
                       {t("settings.pref.langDesc")}
                     </p>

                     <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                        {[
                          { code: "en", script: "English", sub: t("settings.pref.langEnSub"), label: "EN" },
                          { code: "am", script: "አማርኛ", sub: t("settings.pref.langAmSub"), label: "አማ" },
                          { code: "om", script: "Afaan Oromoo", sub: t("settings.pref.langOmSub"), label: "OM" },
                        ].map((item) => {
                          const isSelected = language === item.code;
                          return (
                            <button 
                              key={item.code}
                              type="button"
                              onClick={() => setLanguage(item.code as any)}
                              className={`p-4 rounded-2xl border text-start transition-all relative cursor-pointer active:scale-[0.98] ${
                                isSelected 
                                  ? "bg-[#134e27]/20 border-[#45BA50] shadow-md ring-2 ring-[#45BA50]/30 text-text-primary" 
                                  : "bg-background-secondary-default hover:bg-background-tertiary-default border-border-button-default text-text-secondary"
                              }`}
                            >
                               <div className="flex items-center justify-between mb-1.5">
                                 <span className={`text-base font-black ${isSelected ? "text-[#45BA50]" : "text-text-primary"}`}>
                                   {item.label}
                                 </span>
                                 {isSelected && (
                                   <div className="w-5 h-5 rounded-full bg-[#134e27] text-[#a4fe47] flex items-center justify-center">
                                     <Check className="w-3.5 h-3.5 stroke-[3]" />
                                   </div>
                                 )}
                               </div>
                               <p className="text-xs font-bold text-text-primary">{item.script}</p>
                               <p className="text-[10px] text-text-tertiary truncate mt-0.5">{item.sub}</p>
                            </button>
                          );
                        })}
                     </div>
                  </div>

                  {/* 2. First-Time Guided Walkthrough Replay Card */}
                  <div className="p-5 sm:p-7 rounded-3xl border border-border-button-default bg-background-primary-default shadow-sm space-y-4">
                     <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                       <div className="space-y-1">
                         <div className="flex items-center gap-2">
                           <Compass className="w-5 h-5 text-[#45BA50]" />
                           <h4 className="text-sm font-black text-text-primary">{t("settings.pref.tourTitle")}</h4>
                         </div>
                         <p className="text-xs text-text-secondary leading-relaxed max-w-md">
                           {t("settings.pref.tourDesc")}
                         </p>
                       </div>
                       <button
                         type="button"
                         onClick={() => window.dispatchEvent(new CustomEvent("onboarding:start"))}
                         className="px-5 py-2.5 rounded-2xl bg-[#134e27] hover:bg-[#1a6834] text-[#a4fe47] font-bold text-xs shrink-0 active:scale-95 transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                       >
                         <Compass className="w-4 h-4" />
                         <span>{t("settings.pref.replayTour")}</span>
                       </button>
                     </div>
                  </div>

                  {/* 3. Platform Notifications Info */}
                  <div className="p-5 sm:p-7 rounded-3xl border border-border-button-default bg-background-primary-default shadow-sm space-y-3">
                     <div className="flex items-center gap-2">
                       <Bell className="w-5 h-5 text-[#45BA50]" />
                       <h3 className="text-sm font-black text-text-primary tracking-tight">{t("settings.pushNotifications")}</h3>
                     </div>
                     <p className="text-xs text-text-secondary leading-relaxed">
                       Real-time notifications for job requests, contract milestones, messages, and dispute updates are active automatically for your account.
                     </p>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {error && (
              <div className="p-4 bg-rose-500/10 text-rose-500 rounded-2xl text-xs font-bold text-center border border-rose-500/30">
                {error}
              </div>
            )}
          </form>
        </div>
      </div>

    </div>
  );
}
