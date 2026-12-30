"use client";

import { useState, useTransition, useRef } from "react";
import { useTheme } from "next-themes";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  User,
  Shield,
  Palette,
  Globe,
  RefreshCw,
  Check,
  AlertCircle,
  CheckCircle2,
  Pencil,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { updateAdminPassword, updateAdminProfile } from "@/lib/actions/admin-account";
import { ADMIN_TAB_SESSION_KEY } from "@/components/admin/AdminTabSessionGuard";
import { sanitizeDigitsOnly, sanitizeTextOnlyInput } from "@/lib/input-validation";
import { useLanguage } from "@/context/LanguageContext";

interface AdminProfileProps {
  profile: {
    id: string;
    admin_employee_id?: string | null;
    work_email?: string | null;
    email?: string | null;
    full_name?: string | null;
    phone?: string | null;
    department?: string | null;
    admin_role?: string | null;
    admin_status?: string | null;
    activation_completed_at?: string | Date | null;
    created_at?: string | Date | null;
  };
}

function formatAdminRoleTitle(role?: string | null) {
  switch (role) {
    case "super_admin":
      return "Administrator (Super)";
    case "content_verification_admin":
      return "Verification & Content Admin";
    case "dispute_payment_admin":
      return "Dispute & Payment Admin";
    case "user_support_admin":
      return "Support Admin (Retired · AI Bot)";
    default:
      return "Administrator";
  }
}

export function AdminProfileForm({ profile }: AdminProfileProps) {
  const { theme, setTheme } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const isDark = theme === "dark";

  const [activeTab, setActiveTab] = useState("profile");
  const [isEditing, setIsEditing] = useState(false);

  // Persisted profile fields
  const [savedName, setSavedName] = useState(profile.full_name || "Administrator");
  const [savedPhone, setSavedPhone] = useState(profile.phone || "");
  const [fullNameInput, setFullNameInput] = useState(profile.full_name || "Administrator");
  const [phoneInput, setPhoneInput] = useState(profile.phone || "");
  const [profileMessage, setProfileMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isProfilePending, startProfileTransition] = useTransition();

  // Password form state
  const passwordFormRef = useRef<HTMLFormElement>(null);
  const [isPasswordPending, startPasswordTransition] = useTransition();
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [isPasswordSuccess, setIsPasswordSuccess] = useState(false);

  const workEmail = profile.work_email || profile.email || "—";
  const employeeId = profile.admin_employee_id || "—";
  const roleLabel = formatAdminRoleTitle(profile.admin_role);
  const department = profile.department || "Administration";
  const initials = savedName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "AD";

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);
    startProfileTransition(async () => {
      const res = await updateAdminProfile({
        fullName: fullNameInput,
        phone: phoneInput,
      });
      if (!res.success) {
        setProfileMessage({ ok: false, text: res.error || "Could not update profile." });
        return;
      }
      setSavedName(res.fullName || fullNameInput);
      setSavedPhone(res.phone || "");
      setFullNameInput(res.fullName || fullNameInput);
      setPhoneInput(res.phone || "");
      setIsEditing(false);
      setProfileMessage({ ok: true, text: "Administrator profile saved to database." });
    });
  };

  const handlePasswordSubmit = (formData: FormData) => {
    setPasswordMessage(null);
    const pwd = String(formData.get("password") || "");
    const confirm = String(formData.get("confirmPassword") || "");

    if (pwd !== confirm) {
      setIsPasswordSuccess(false);
      setPasswordMessage("Password confirmation does not match.");
      return;
    }

    startPasswordTransition(async () => {
      const result = await updateAdminPassword(formData);
      setIsPasswordSuccess(Boolean(result.success));
      setPasswordMessage(
        result.success
          ? result.message || "Password updated successfully."
          : result.error || "Failed to update password."
      );
      if (result.success) {
        passwordFormRef.current?.reset();
        try {
          window.sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
        } catch {
          // ignore
        }
        window.location.replace("/admin/login?passwordChanged=1");
      }
    });
  };

  const handleSignOutAll = async () => {
    try {
      window.sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
    } catch {
      // ignore
    }
    await fetch("/api/admin/sign-out", { method: "POST", credentials: "include", cache: "no-store" }).catch(() => undefined);
    window.location.replace("/admin/login?logout=1");
  };

  return (
    <div className="space-y-6">
      {/* Header + Clear View/Update Mode Badge */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-semibold text-foreground">{t("adminExtra.prof.title")}</h2>
            <Badge variant="outline" className="text-[11px] font-semibold">
              {isEditing ? "Updating Profile" : "Viewing Profile"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Review your assigned administrative identity, update contact details, or change your password.
          </p>
        </div>

        <Button
          type="button"
          variant={isEditing ? "outline" : "default"}
          size="sm"
          onClick={() => {
            setActiveTab("profile");
            setProfileMessage(null);
            if (isEditing) {
              setFullNameInput(savedName);
              setPhoneInput(savedPhone);
              setIsEditing(false);
            } else {
              setIsEditing(true);
            }
          }}
        >
          <Pencil className="w-3.5 h-3.5 mr-1.5" />
          {isEditing ? "Cancel Editing" : "Update Profile"}
        </Button>
      </div>

      {/* Staff Identity Summary Card (Always clear Read-Only View) */}
      <Card className="border-border bg-card">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <Avatar className="size-16 bg-secondary border border-border shrink-0">
              <AvatarFallback className="bg-accent text-accent-foreground text-xl font-bold">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Full Name</p>
                <p className="text-sm font-bold text-foreground mt-0.5">{savedName}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Employee ID</p>
                <p className="font-mono text-sm font-bold text-foreground mt-0.5">{employeeId}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Assigned Role</p>
                <p className="text-sm font-semibold text-accent mt-0.5">{roleLabel}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Status</p>
                <Badge className="mt-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 capitalize">
                  {profile.admin_status || "active"}
                </Badge>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Work Email</p>
                <p className="text-xs font-medium text-foreground mt-0.5 break-all">{workEmail}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Phone</p>
                <p className="font-mono text-xs font-medium text-foreground mt-0.5">{savedPhone || "Not set"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Department</p>
                <p className="text-xs font-medium text-foreground mt-0.5">{department}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {profileMessage && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            profileMessage.ok
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              : "bg-destructive/10 border-destructive/30 text-destructive"
          }`}
        >
          {profileMessage.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{profileMessage.text}</span>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-secondary border border-border p-1">
          <TabsTrigger value="profile" className="data-[state=active]:bg-card data-[state=active]:text-foreground">
            <User className="w-4 h-4 mr-2" />
            {isEditing ? "Edit Details & Display" : "Profile & Display"}
          </TabsTrigger>
          <TabsTrigger value="security" className="data-[state=active]:bg-card data-[state=active]:text-foreground">
            <Shield className="w-4 h-4 mr-2" />
            {t("adminExtra.common.security")}
          </TabsTrigger>
        </TabsList>

        {/* ── 1. Profile & Preferences Tab ── */}
        <TabsContent value="profile" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {isEditing ? (
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-medium">Update Personal Details</CardTitle>
                <CardDescription>
                  Changes save directly to your administrator record. Role, Employee ID, and Work Email are managed by System Administration.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="adminFullName">Full Name (Letters Only)</Label>
                      <Input
                        id="adminFullName"
                        required
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(sanitizeTextOnlyInput(e.target.value, 120))}
                        className="bg-secondary border-border focus:border-accent"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="adminPhone">Phone Number (Digits Only)</Label>
                      <Input
                        id="adminPhone"
                        type="tel"
                        inputMode="numeric"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(sanitizeDigitsOnly(e.target.value, 13))}
                        placeholder="0912345678"
                        className="bg-secondary border-border focus:border-accent"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Work Email (Read-Only)</Label>
                      <Input value={workEmail} disabled className="bg-secondary/60 border-border opacity-75" />
                    </div>
                    <div className="space-y-2">
                      <Label>Assigned Role (Read-Only)</Label>
                      <Input value={roleLabel} disabled className="bg-secondary/60 border-border opacity-75" />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setFullNameInput(savedName);
                        setPhoneInput(savedPhone);
                        setIsEditing(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={isProfilePending}>
                      {isProfilePending ? (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                          {t("adminExtra.common.savingDots")}
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4 mr-2" />
                          {t("adminExtra.common.saveChanges")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-medium">{t("adminExtra.prof.displayPrefs")}</CardTitle>
              <CardDescription>{t("adminExtra.prof.displayPrefsDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Palette className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="font-medium text-foreground">{t("adminExtra.prof.darkMode")}</p>
                    <p className="text-sm text-muted-foreground">{t("adminExtra.prof.darkModeDesc")}</p>
                  </div>
                </div>
                <Switch
                  checked={isDark}
                  onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/60">
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="font-medium text-foreground">Workspace Language</p>
                    <p className="text-sm text-muted-foreground">Switches admin portal display language immediately.</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { code: "en", label: "EN" },
                      { code: "am", label: "አማ" },
                      { code: "om", label: "ORO" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLanguage(item.code)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        language === item.code
                          ? "bg-accent text-accent-foreground border-accent"
                          : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 2. Security Tab ── */}
        <TabsContent value="security" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-medium">{t("adminExtra.prof.pwTitle")}</CardTitle>
              <CardDescription>{t("adminExtra.prof.pwDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {passwordMessage && (
                <div
                  className={`p-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                    isPasswordSuccess
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                      : "bg-destructive/10 border-destructive/30 text-destructive"
                  }`}
                >
                  {isPasswordSuccess ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{passwordMessage}</span>
                </div>
              )}

              <form ref={passwordFormRef} action={handlePasswordSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">{t("adminExtra.prof.currPw")}</Label>
                  <Input
                    id="currentPassword"
                    name="currentPassword"
                    type="password"
                    required
                    placeholder={t("adminExtra.prof.currPwPh")}
                    className="bg-secondary border-border focus:border-accent max-w-md"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">{t("adminExtra.prof.newPw")}</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    required
                    placeholder={t("adminExtra.prof.newPwPh")}
                    className="bg-secondary border-border focus:border-accent max-w-md"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">{t("adminExtra.prof.confirmPw")}</Label>
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    required
                    placeholder={t("adminExtra.prof.confirmPwPh")}
                    className="bg-secondary border-border focus:border-accent max-w-md"
                  />
                </div>
                <Button variant="outline" type="submit" disabled={isPasswordPending}>
                  {isPasswordPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      {t("adminExtra.common.saving")}
                    </>
                  ) : (
                    t("common.save")
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent" />
                <span>Tab-Bound Session Protection</span>
              </CardTitle>
              <CardDescription>
                Your administrator session automatically expires when you sign out or close this browser tab.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground">
                Active session for <span className="font-mono font-semibold text-foreground">{employeeId}</span>
              </div>
              <Button variant="destructive" size="sm" type="button" onClick={handleSignOutAll}>
                <LogOut className="w-3.5 h-3.5 mr-1.5" />
                Sign Out &amp; Invalidate Session
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
