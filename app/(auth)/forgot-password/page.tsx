"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { useLanguage } from "@/context/LanguageContext";
import { HumanVerificationField, type HumanVerificationHandle, type HumanVerificationState } from "@/components/security/HumanVerificationField";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [humanVerify, setHumanVerify] = useState<HumanVerificationState | null>(null);
  const humanRef = useRef<HumanVerificationHandle | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError("");
    setMessage("");

    try {
      // Use the host serving this page so preview, production, and local reset
      // links do not inherit a stale NEXT_PUBLIC_APP_URL from another deploy.
      const redirectTo = new URL("/reset-password", window.location.origin).toString();
      const { error: resetError } = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo,
      }, {
        headers: {
          "x-human-verification": JSON.stringify({
            token: humanVerify?.token || "",
            answer: humanVerify?.answer || "",
            recaptchaToken: humanVerify?.recaptchaToken || "",
            turnstileToken: humanVerify?.turnstileToken || "",
            honeypot: humanVerify?.honeypot || "",
          }),
        },
      });

      if (resetError) {
        setError(resetError.message || t("auth.forgot.errSend"));
        void humanRef.current?.refresh();
        return;
      }

      setMessage(t("auth.forgot.sentMsg"));
    } catch (err: any) {
      setError(err.message || t("auth.forgot.errSend"));
      void humanRef.current?.refresh();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090b] px-6 py-10 text-white">
      <main className="mx-auto flex min-h-[calc(100dvh-80px)] w-full max-w-[420px] flex-col justify-center">
        <div className="mb-8 text-center">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-green-400">{t("auth.forgot.badge")}</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">{t("auth.forgot.title")}</h1>
          <p className="mt-3 text-sm font-medium text-zinc-400">
            {t("auth.forgot.subtitle")}
          </p>
        </div>

        {message ? <div className="mb-5 rounded-2xl border border-green-500/20 bg-green-500/10 p-4 text-sm font-semibold text-green-300">{message}</div> : null}
        {error ? <div className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm font-semibold text-red-300">{error}</div> : null}

        <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-950/80 p-5 shadow-2xl">
          <div>
            <label className="ml-1 text-[13px] font-medium text-zinc-300">{t("auth.forgot.emailLabel")}</label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              placeholder={t("auth.forgot.placeholder")}
              className="mt-1.5 h-[52px] w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-medium outline-none transition placeholder:text-zinc-500 focus:border-green-400"
            />
          </div>
          <HumanVerificationField
            ref={humanRef}
            purpose="forgot_password"
            theme="dark"
            onChange={setHumanVerify}
          />
          <button
            type="submit"
            disabled={isLoading || !humanVerify?.isReady}
            className="h-[52px] w-full rounded-full bg-green-400 text-sm font-black text-black transition hover:bg-green-500 disabled:opacity-70"
          >
            {isLoading ? t("auth.forgot.sending") : t("auth.forgot.sendBtn")}
          </button>
        </form>

        <Link href="/login" className="mt-6 text-center text-sm font-bold text-green-400 hover:text-green-300">
          {t("auth.forgot.backLogin")}
        </Link>
      </main>
    </div>
  );
}
