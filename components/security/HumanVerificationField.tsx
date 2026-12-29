"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { RiRefreshLine, RiShieldCheckLine } from "@remixicon/react";
import { useLanguage } from "@/context/LanguageContext";
import type { HumanVerificationPurpose } from "@/lib/human-verification";

export interface HumanVerificationState {
  token: string;
  answer: string;
  recaptchaToken: string;
  turnstileToken: string;
  honeypot: string;
  isReady: boolean;
}

export interface HumanVerificationHandle {
  refresh: () => Promise<void>;
}

const COPY = {
  en: {
    label: "Human security check",
    loading: "Loading security check…",
    prompt: "Solve to verify:",
    answerPlaceholder: "Answer",
    refreshAria: "New security question",
    loadFailed: "Could not load security check. Click refresh to try again.",
    widgetFallback: "Verification widget could not load; using backup check below.",
  },
  am: {
    label: "የሰው ደህንነት ማረጋገጫ",
    loading: "የደህንነት ማረጋገጫ በመጫን ላይ…",
    prompt: "ለማረጋገጥ ይፍቱ፦",
    answerPlaceholder: "መልስ",
    refreshAria: "አዲስ የደህንነት ጥያቄ",
    loadFailed: "የደህንነት ማረጋገጫውን መጫን አልተቻለም። እንደገና ለመሞከር አድስን ይጫኑ።",
    widgetFallback: "ማረጋገጫው መጫን አልቻለም፤ ከታች ያለውን ተለዋጭ ይጠቀሙ።",
  },
  om: {
    label: "Mirkaneeffannaa nageenya namaa",
    loading: "Mirkaneeffannaan fe'amaa jira…",
    prompt: "Mirkaneeffachuuf furmaata galchi:",
    answerPlaceholder: "Deebii",
    refreshAria: "Gaaffii nageenyaa haaraa",
    loadFailed: "Mirkaneeffannaa fe'uun hin danda'amne. Irra deebi'ii yaali.",
    widgetFallback: "Qormaanni fe'amuu hin dandeenye; kan armaan gadii fayyadami.",
  },
} as const;

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: "light" | "dark";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => number;
      reset?: (id?: number) => void;
    };
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: "light" | "dark" | "auto";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      remove?: (id: string) => void;
    };
  }
}

export const HumanVerificationField = forwardRef<
  HumanVerificationHandle,
  {
    purpose: HumanVerificationPurpose;
    theme?: "dark" | "auto";
    onChange?: (state: HumanVerificationState) => void;
  }
>(function HumanVerificationField({ purpose, theme = "dark", onChange }, ref) {
  const { language } = useLanguage();
  const copy = COPY[language as keyof typeof COPY] ?? COPY.en;

  const [mode, setMode] = useState<"recaptcha" | "turnstile" | "builtin">("builtin");
  const [question, setQuestion] = useState<string>("");
  const [token, setToken] = useState<string>("");
  const [answer, setAnswer] = useState<string>("");
  const [recaptchaToken, setRecaptchaToken] = useState<string>("");
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [recaptchaSiteKey, setRecaptchaSiteKey] = useState<string>("");
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string>("");
  const [honeypot, setHoneypot] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const recaptchaBoxRef = useRef<HTMLDivElement | null>(null);
  const recaptchaWidgetIdRef = useRef<number | null>(null);
  const turnstileBoxRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const emitChange = useCallback(
    (next: {
      token: string;
      answer: string;
      recaptchaToken: string;
      turnstileToken: string;
      honeypot: string;
      mode: "recaptcha" | "turnstile" | "builtin";
    }) => {
      const isReady =
        next.mode === "recaptcha"
          ? Boolean(next.recaptchaToken.trim())
          : next.mode === "turnstile"
            ? Boolean(next.turnstileToken.trim())
            : Boolean(next.token && next.answer.trim());
      onChange?.({
        token: next.token,
        answer: next.answer,
        recaptchaToken: next.recaptchaToken,
        turnstileToken: next.turnstileToken,
        honeypot: next.honeypot,
        isReady,
      });
    },
    [onChange],
  );

  const fetchChallenge = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setFallbackNotice(null);
    setAnswer("");
    setRecaptchaToken("");
    setTurnstileToken("");
    try {
      const res = await fetch(`/api/security/challenge?purpose=${encodeURIComponent(purpose)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.token || !data?.question) {
        setLoadError(copy.loadFailed);
        return;
      }
      const nextMode: "recaptcha" | "turnstile" | "builtin" =
        data.mode === "recaptcha" && data.recaptchaSiteKey
          ? "recaptcha"
          : data.mode === "turnstile" && data.turnstileSiteKey
            ? "turnstile"
            : "builtin";
      setMode(nextMode);
      setRecaptchaSiteKey(String(data.recaptchaSiteKey || ""));
      setTurnstileSiteKey(String(data.turnstileSiteKey || ""));
      setToken(String(data.token));
      setQuestion(String(data.question));
      if (nextMode === "recaptcha" && recaptchaWidgetIdRef.current !== null && window.grecaptcha?.reset) {
        try {
          window.grecaptcha.reset(recaptchaWidgetIdRef.current);
        } catch {}
      }
      emitChange({
        token: String(data.token),
        answer: "",
        recaptchaToken: "",
        turnstileToken: "",
        honeypot,
        mode: nextMode,
      });
    } catch {
      setLoadError(copy.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [copy.loadFailed, emitChange, honeypot, purpose]);

  useImperativeHandle(ref, () => ({ refresh: fetchChallenge }), [fetchChallenge]);

  useEffect(() => {
    void fetchChallenge();
    const handleOnline = () => {
      void fetchChallenge();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purpose]);

  useEffect(() => {
    if (mode !== "recaptcha" || !recaptchaSiteKey || !recaptchaBoxRef.current) return;
    let active = true;

    const mountRecaptcha = () => {
      if (!active || !recaptchaBoxRef.current || !window.grecaptcha) return;
      window.grecaptcha.ready(() => {
        if (!active || !recaptchaBoxRef.current || !window.grecaptcha) return;
        try {
          if (recaptchaWidgetIdRef.current === null) {
            recaptchaWidgetIdRef.current = window.grecaptcha.render(recaptchaBoxRef.current, {
              sitekey: recaptchaSiteKey,
              theme: theme === "dark" ? "dark" : "light",
              callback: (tok: string) => {
                if (!active) return;
                setRecaptchaToken(tok);
                emitChange({ token, answer, recaptchaToken: tok, turnstileToken, honeypot, mode: "recaptcha" });
              },
              "expired-callback": () => {
                if (!active) return;
                setRecaptchaToken("");
                emitChange({ token, answer, recaptchaToken: "", turnstileToken, honeypot, mode: "recaptcha" });
              },
              "error-callback": () => {
                if (!active) return;
                setMode("builtin");
                setFallbackNotice(copy.widgetFallback);
              },
            });
          }
        } catch {
          setMode("builtin");
          setFallbackNotice(copy.widgetFallback);
        }
      });
    };

    if (window.grecaptcha) {
      mountRecaptcha();
    } else {
      const script = document.createElement("script");
      script.src = "https://www.google.com/recaptcha/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = mountRecaptcha;
      script.onerror = () => {
        if (!active) return;
        setMode("builtin");
        setFallbackNotice(copy.widgetFallback);
      };
      document.head.appendChild(script);
    }

    return () => {
      active = false;
    };
  }, [answer, copy.widgetFallback, emitChange, honeypot, mode, recaptchaSiteKey, theme, token, turnstileToken]);

  useEffect(() => {
    if (mode !== "turnstile" || !turnstileSiteKey || !turnstileBoxRef.current) return;
    let active = true;

    const mountWidget = () => {
      if (!active || !turnstileBoxRef.current || !window.turnstile) return;
      try {
        if (turnstileWidgetIdRef.current && window.turnstile.remove) {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        }
        turnstileWidgetIdRef.current = window.turnstile.render(turnstileBoxRef.current, {
          sitekey: turnstileSiteKey,
          theme: theme === "dark" ? "dark" : "auto",
          callback: (tok: string) => {
            if (!active) return;
            setTurnstileToken(tok);
            emitChange({ token, answer, recaptchaToken, turnstileToken: tok, honeypot, mode: "turnstile" });
          },
          "expired-callback": () => {
            if (!active) return;
            setTurnstileToken("");
            emitChange({ token, answer, recaptchaToken, turnstileToken: "", honeypot, mode: "turnstile" });
          },
          "error-callback": () => {
            if (!active) return;
            setMode("builtin");
            setFallbackNotice(copy.widgetFallback);
          },
        });
      } catch {
        setMode("builtin");
        setFallbackNotice(copy.widgetFallback);
      }
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = mountWidget;
      script.onerror = () => {
        if (!active) return;
        setMode("builtin");
        setFallbackNotice(copy.widgetFallback);
      };
      document.head.appendChild(script);
    }

    return () => {
      active = false;
    };
  }, [answer, copy.widgetFallback, emitChange, honeypot, mode, recaptchaToken, theme, token, turnstileSiteKey]);

  const containerCls =
    theme === "dark"
      ? "rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3.5 space-y-2.5 text-zinc-200"
      : "rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-3.5 space-y-2.5 text-zinc-800 dark:text-zinc-200";
  const inputCls =
    theme === "dark"
      ? "w-24 h-10 rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-center text-sm font-bold text-white outline-none focus:border-green-400"
      : "w-24 h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 text-center text-sm font-bold text-zinc-900 dark:text-white outline-none focus:border-emerald-500";

  return (
    <div className={containerCls}>
      {/* Hidden fields for Server Action form submissions + honeypot */}
      <input type="hidden" name="humanChallengeToken" value={token} />
      <input type="hidden" name="humanChallengeAnswer" value={answer} />
      <input type="hidden" name="recaptchaToken" value={recaptchaToken} />
      <input type="hidden" name="turnstileToken" value={turnstileToken} />
      <input
        type="text"
        name="website"
        value={honeypot}
        onChange={(e) => {
          setHoneypot(e.target.value);
          emitChange({ token, answer, recaptchaToken, turnstileToken, honeypot: e.target.value, mode });
        }}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="sr-only"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <RiShieldCheckLine className="size-4 text-emerald-500 shrink-0" aria-hidden />
          <span>{copy.label}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchChallenge()}
          aria-label={copy.refreshAria}
          className="inline-flex items-center gap-1 text-[11px] font-medium opacity-75 hover:opacity-100 cursor-pointer"
        >
          <RiRefreshLine className="size-3.5" />
        </button>
      </div>

      {fallbackNotice ? (
        <p className="text-[11px] opacity-75">{fallbackNotice}</p>
      ) : null}

      {mode === "recaptcha" || mode === "turnstile" ? (
        <div className="space-y-2">
          {mode === "recaptcha" ? (
            <div ref={recaptchaBoxRef} className="min-h-[78px] overflow-x-auto" />
          ) : (
            <div ref={turnstileBoxRef} className="min-h-[65px]" />
          )}
          {!recaptchaToken && !turnstileToken && (
            <button
              type="button"
              onClick={() => {
                setMode("builtin");
                setFallbackNotice(null);
                emitChange({
                  token,
                  answer,
                  recaptchaToken: "",
                  turnstileToken: "",
                  honeypot,
                  mode: "builtin",
                });
              }}
              className="text-[11px] font-medium underline underline-offset-2 opacity-75 hover:opacity-100 cursor-pointer"
            >
              Having trouble with the widget? Use backup security question
            </button>
          )}
        </div>
      ) : null}
      {loadError ? (
        <p className="text-xs text-red-400">{loadError}</p>
      ) : loading ? (
        <p className="text-xs opacity-70">{copy.loading}</p>
      ) : mode === "builtin" ? (
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-medium">
            <span className="opacity-80 me-1.5">{copy.prompt}</span>
            <span className="font-mono font-bold tracking-wide" dir="ltr">
              {question} = ?
            </span>
          </div>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={answer}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9-]/g, "").slice(0, 6);
              setAnswer(cleaned);
              emitChange({ token, answer: cleaned, recaptchaToken, turnstileToken, honeypot, mode });
            }}
            placeholder={copy.answerPlaceholder}
            aria-label={copy.prompt}
            className={inputCls}
          />
        </div>
      ) : null}
    </div>
  );
});
