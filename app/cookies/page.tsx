"use client";

import React from "react";
import Link from "next/link";
import { Cookie, ArrowLeft, Sliders } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function CookiePolicyPage() {
  const { t } = useLanguage();

  const triggerCookieModal = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("skid-open-cookie-preferences"));
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0f14] text-zinc-200 selection:bg-emerald-500 selection:text-black">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-[#0d0f14]/85 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors group"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>{t("legal.backHome")}</span>
          </Link>
          <div className="flex items-center gap-4 text-xs font-medium text-zinc-400">
            <Link href="/terms" className="hover:text-white transition-colors">{t("legal.nav.terms")}</Link>
            <span>&bull;</span>
            <Link href="/privacy" className="hover:text-white transition-colors">{t("legal.nav.privacy")}</Link>
            <span>&bull;</span>
            <span className="text-emerald-400 font-semibold">{t("legal.nav.cookies")}</span>
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <section className="border-b border-white/5 bg-gradient-to-b from-white/[0.02] to-transparent py-16 px-6">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
            <Cookie className="w-3.5 h-3.5" />
            <span>{t("cookies.badge")}</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
            {t("cookies.title")}
          </h1>
          <p className="text-zinc-400 text-sm md:text-base max-w-2xl leading-relaxed">
            {t("cookies.subtitle")}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={triggerCookieModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-semibold transition-all cursor-pointer shadow-md"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{t("cookies.changeBtn")}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-12 leading-relaxed text-sm text-zinc-300">
        {/* Section 1 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">1</span>
            {t("cookies.sec1.title")}
          </h2>
          <p>{t("cookies.sec1.body")}</p>
        </section>

        {/* Section 2 */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">2</span>
            {t("cookies.sec2.title")}
          </h2>

          <div className="space-y-3">
            {/* Category 1: Essential */}
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white text-sm">{t("cookies.cat1.title")}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {t("cookies.cat1.badge")}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{t("cookies.cat1.body")}</p>
            </div>

            {/* Category 2: Functional */}
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white text-sm">{t("cookies.cat2.title")}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  {t("cookies.cat2.badge")}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{t("cookies.cat2.intro")}</p>
              <ul className="list-disc list-inside text-xs text-zinc-400 pl-2 space-y-1">
                <li>{t("cookies.cat2.li1")}</li>
                <li>{t("cookies.cat2.li2")}</li>
                <li>{t("cookies.cat2.li3")}</li>
              </ul>
            </div>

            {/* Category 3: PWA & Offline Cache */}
            <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white text-sm">{t("cookies.cat3.title")}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">
                  {t("cookies.cat3.badge")}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{t("cookies.cat3.body")}</p>
            </div>
          </div>
        </section>

        {/* Section 3 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">3</span>
            {t("cookies.sec3.title")}
          </h2>
          <p>{t("cookies.sec3.intro")}</p>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-white text-xs">{t("cookies.sec3.cardTitle")}</h3>
              <p className="text-xs text-zinc-400">{t("cookies.sec3.cardDesc")}</p>
            </div>
            <button
              type="button"
              onClick={triggerCookieModal}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
            >
              {t("cookies.sec3.cardBtn")}
            </button>
          </div>
          <p className="text-xs text-zinc-400 pt-2">{t("cookies.sec3.browserNote")}</p>
        </section>

        {/* Section 4 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">4</span>
            {t("cookies.sec4.title")}
          </h2>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-xs space-y-1 text-zinc-400">
            <p><strong className="text-white">{t("cookies.sec4.project")}</strong> {t("cookies.sec4.projectVal")}</p>
            <p><strong className="text-white">{t("cookies.sec4.inquiries")}</strong> privacy@direskill.com</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 px-6 text-center text-xs text-zinc-500">
        <p>{t("cookies.footer")}</p>
      </footer>
    </div>
  );
}
