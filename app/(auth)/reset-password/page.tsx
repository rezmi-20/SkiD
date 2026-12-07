"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { useLanguage } from "@/context/LanguageContext";

function validatePassword(password: string, t: (key: any) => string) {
  if (password.length < 8) return t("auth.reset.errMinLen");
  if (!/[A-Z]/.test(password)) return t("auth.reset.errUpper");
  if (!/[a-z]/.test(password)) return t("auth.reset.errLower");
  if (!/[0-9]/.test(password)) return t("auth.reset.errNumber");
  if (!/[^A-Za-z0-9]/.test(password)) return t("auth.reset.errSymbol");
  return null;
}

export default function ResetPasswordPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const linkError = searchParams.get("error");
  const initialError = token
    ? ""
    : linkError?.toUpperCase() === "INVALID_TOKEN"
      ? t("auth.reset.errInvalidToken")
      : t("auth.reset.errMissingToken");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;

    const validationError = validatePassword(password, t);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (password !== confirmPassword) {
      setError(t("auth.reset.errMismatch"));
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (resetError) {
        setError(resetError.message || t("auth.reset.errFailed"));
        return;
      }

      router.replace("/login?reset=success");
    } catch (err: any) {
      setError(err.message || t("auth.reset.errFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090b] px-6 py-10 text-white">
      <main className="mx-auto flex min-h-[calc(100dvh-80px)] w-full max-w-[420px] flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-green-400">{t("auth.forgot.badge")}</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">{t("auth.reset.title")}</h1>
          <p className="mt-3 text-sm font-medium text-zinc-400">
            {t("auth.reset.subtitle")}
          </p>
        </div>

        {error ? <div className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm font-semibold text-red-300">{error}</div> : null}

        <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-950/80 p-5 shadow-2xl">
          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.reset.newPassLabel")}</label>
            <div className="relative mt-1.5">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="new-password"
                className="h-[52px] w-full rounded-2xl border border-zinc-700 bg-zinc-900 pl-4 pr-12 text-sm font-medium outline-none transition focus:border-green-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-4 flex items-center transition-colors"
                aria-label={showPassword ? t("auth.reset.hidePass") : t("auth.reset.showPass")}
              >
                {showPassword ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 hover:text-white">
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 hover:text-white">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.reset.confirmPassLabel")}</label>
            <div className="relative mt-1.5">
              <input
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                autoComplete="new-password"
                className="h-[52px] w-full rounded-2xl border border-zinc-700 bg-zinc-900 pl-4 pr-12 text-sm font-medium outline-none transition focus:border-green-400"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute inset-y-0 right-0 pr-4 flex items-center transition-colors"
                aria-label={showConfirmPassword ? t("auth.reset.hidePass") : t("auth.reset.showPass")}
              >
                {showConfirmPassword ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 hover:text-white">
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 hover:text-white">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={isLoading || !token}
            className="h-[52px] w-full rounded-full bg-green-400 text-sm font-black text-black transition hover:bg-green-500 disabled:opacity-70"
          >
            {isLoading ? t("auth.reset.saving") : t("auth.reset.submitBtn")}
          </button>
        </form>

        <Link href="/login" className="mt-6 text-center text-sm font-bold text-green-400 hover:text-green-300">
          {t("auth.forgot.backLogin")}
        </Link>
      </main>
    </div>
  );
}
