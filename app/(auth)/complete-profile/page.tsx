"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";

type SocialProfileState = {
  completed?: boolean;
  route?: string | null;
  email?: string;
  name?: string;
  avatarUrl?: string;
};

export default function CompleteProfilePage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [profile, setProfile] = useState<SocialProfileState | null>(null);
  const [role, setRole] = useState<"client" | "worker">("client");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState("");
  const [avatarFileName, setAvatarFileName] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/social-profile", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(t("auth.complete.errSignInGoogle"));
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        if (data.completed && data.route) {
          router.replace(data.route);
          return;
        }
        setProfile(data);
        setFullName(data.name || "");
      })
      .catch((err) => {
        if (active) setError(err.message || t("auth.complete.errLoadGoogle"));
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleAvatarFile = async (file: File | null) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Profile photo must be JPG, PNG, or WEBP.");
      return;
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Could not read profile photo."));
        image.src = objectUrl;
      });
      const scale = Math.min(1, 800 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare profile photo.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.74));
      if (!blob || blob.size > 250 * 1024) throw new Error("Choose a smaller photo (under 250 KB after compression).");
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read profile photo."));
        reader.readAsDataURL(blob);
      });
      setAvatarDataUrl(dataUrl);
      setAvatarFileName(file.name);
      setError("");
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : "Could not prepare profile photo.");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleSwitchAccount = async () => {
    setIsSwitchingAccount(true);
    try {
      const { authClient } = await import("@/lib/auth/client");
      await authClient.signOut().catch(() => undefined);
      await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" }).catch(() => undefined);
    } finally {
      window.location.href = "/register/client?logout=1";
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    if (!avatarDataUrl && !profile?.avatarUrl) {
      setError("Please upload a profile photo to complete your account.");
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/social-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role, fullName, phone, avatarDataUrl: avatarDataUrl || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || t("auth.complete.errSave"));
        return;
      }
      router.replace(data.route || "/login");
    } catch (err: any) {
      setError(err.message || t("auth.complete.errSave"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090b] px-6 py-10 text-white">
      <main className="mx-auto flex min-h-[calc(100dvh-80px)] w-full max-w-[440px] flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-green-400">{t("auth.complete.badge")}</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">{t("auth.complete.title")}</h1>
          <p className="mt-3 text-sm font-medium text-zinc-400">
            {t("auth.complete.subtitle")}
          </p>
          <button
            type="button"
            onClick={handleSwitchAccount}
            disabled={isSwitchingAccount}
            className="mt-3 text-xs font-bold text-green-400 hover:text-green-300 underline underline-offset-4 transition disabled:opacity-60 cursor-pointer"
          >
            {isSwitchingAccount
              ? "Signing out..."
              : "Want standard email & password registration or another account? Sign out"}
          </button>
        </div>

        {error ? (
          <div className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-950/80 p-5 shadow-2xl">
          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">
              {t("auth.reg.profilePhoto")} <span className="text-red-400">*</span>
            </label>
            <div className="mt-1.5 flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-3">
              {(avatarDataUrl || profile?.avatarUrl) ? (
                <img
                  src={avatarDataUrl || profile?.avatarUrl}
                  alt="Profile photo"
                  className="h-12 w-12 rounded-full object-cover border border-green-400/40 shrink-0"
                />
              ) : (
                <div className="h-12 w-12 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-400 shrink-0">
                  Photo
                </div>
              )}
              <label className="flex-1 cursor-pointer rounded-xl border border-dashed border-zinc-700 bg-zinc-950 px-3 py-2 text-center text-xs font-semibold text-zinc-300 hover:border-green-400/50 transition">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleAvatarFile(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                />
                {avatarFileName || (profile?.avatarUrl ? "Change Google photo (optional)" : "Upload clear profile photo")}
              </label>
            </div>
          </div>

          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.complete.emailLabel")}</label>
            <input
              value={profile?.email || ""}
              disabled
              className="mt-1.5 h-[52px] w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-medium text-zinc-400"
            />
          </div>

          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.complete.fullNameLabel")}</label>
            <input
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              minLength={2}
              className="mt-1.5 h-[52px] w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-medium outline-none transition focus:border-green-400"
            />
          </div>

          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.complete.phoneLabel")}</label>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
              placeholder="0911 997 755"
              className="mt-1.5 h-[52px] w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-medium outline-none transition placeholder:text-zinc-500 focus:border-green-400"
            />
          </div>

          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.complete.accountTypeLabel")}</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["client", "worker"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRole(value)}
                  className={`h-[48px] rounded-2xl border text-sm font-bold capitalize transition ${
                    role === value ? "border-green-400 bg-green-400 text-black" : "border-zinc-700 bg-zinc-900 text-white"
                  }`}
                >
                  {t(`auth.complete.role.${value}` as any)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="h-[52px] w-full rounded-full bg-green-400 text-sm font-black text-black transition hover:bg-green-500 disabled:opacity-70"
          >
            {isLoading ? t("auth.complete.saving") : t("auth.complete.continue")}
          </button>
        </form>
      </main>
    </div>
  );
}
