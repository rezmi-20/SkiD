"use client";

import React from "react";
import Link from "next/link";
import { Shield, ArrowLeft, Lock, EyeOff, Server, FileCheck, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function PrivacyContent() {
  const { t } = useLanguage();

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
            <span className="text-emerald-400 font-semibold">{t("legal.nav.privacy")}</span>
            <span>&bull;</span>
            <Link href="/cookies" className="hover:text-white transition-colors">{t("legal.nav.cookies")}</Link>
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <section className="border-b border-white/5 bg-gradient-to-b from-white/[0.02] to-transparent py-16 px-6">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
            <Shield className="w-3.5 h-3.5" />
            <span>{t("privacy.badge")}</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
            {t("privacy.title")}
          </h1>
          <p className="text-zinc-400 text-sm md:text-base max-w-2xl leading-relaxed">
            {t("privacy.subtitle")}
          </p>
          <div className="text-xs text-zinc-500 pt-2 flex items-center gap-3">
            <span>{t("privacy.updated")}</span>
            <span>&bull;</span>
            <span>{t("privacy.version")}</span>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-12 leading-relaxed text-sm text-zinc-300">
        {/* Section 1 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">1</span>
            {t("privacy.sec1.title")}
          </h2>
          <p>{t("privacy.sec1.intro")}</p>
          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <h3 className="font-semibold text-white text-xs uppercase tracking-wider text-emerald-400">{t("privacy.sec1.c1Title")}</h3>
              <p className="text-xs text-zinc-400">{t("privacy.sec1.c1Body")}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <h3 className="font-semibold text-white text-xs uppercase tracking-wider text-emerald-400">{t("privacy.sec1.c2Title")}</h3>
              <p className="text-xs text-zinc-400">{t("privacy.sec1.c2Body")}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <h3 className="font-semibold text-white text-xs uppercase tracking-wider text-emerald-400">{t("privacy.sec1.c3Title")}</h3>
              <p className="text-xs text-zinc-400">{t("privacy.sec1.c3Body")}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
              <h3 className="font-semibold text-white text-xs uppercase tracking-wider text-emerald-400">{t("privacy.sec1.c4Title")}</h3>
              <p className="text-xs text-zinc-400">{t("privacy.sec1.c4Body")}</p>
            </div>
          </div>
        </section>

        {/* Section 2 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">2</span>
            {t("privacy.sec2.title")}
          </h2>
          <div className="p-4 rounded-2xl bg-emerald-500/[0.03] border border-emerald-500/10 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-medium text-xs">
              <Lock className="w-4 h-4" />
              <span>{t("privacy.sec2.badge")}</span>
            </div>
            <p className="text-zinc-300 text-xs leading-relaxed">
              {t("privacy.sec2.body")}
            </p>
          </div>
        </section>

        {/* Section 3 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">3</span>
            {t("privacy.sec3.title")}
          </h2>
          <p>{t("privacy.sec3.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li><strong className="text-zinc-200">{t("privacy.sec3.li1Title")}</strong> {t("privacy.sec3.li1Body")}</li>
            <li><strong className="text-zinc-200">{t("privacy.sec3.li2Title")}</strong> {t("privacy.sec3.li2Body")}</li>
          </ul>
        </section>

        {/* Section 4 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">4</span>
            {t("privacy.sec4.title")}
          </h2>
          <p>{t("privacy.sec4.body")}</p>
        </section>

        {/* Section 5 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">5</span>
            {t("privacy.sec5.title")}
          </h2>
          <p>{t("privacy.sec5.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li><strong className="text-zinc-200">{t("privacy.sec5.li1Title")}</strong> {t("privacy.sec5.li1Body")}</li>
            <li><strong className="text-zinc-200">{t("privacy.sec5.li2Title")}</strong> {t("privacy.sec5.li2Body")}</li>
          </ul>
        </section>

        {/* Section 6 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">6</span>
            {t("privacy.sec6.title")}
          </h2>
          <p>{t("privacy.sec6.intro")}</p>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-xs space-y-1 text-zinc-400">
            <p><strong className="text-white">{t("privacy.sec6.dpo")}</strong> {t("privacy.sec6.dpoVal")}</p>
            <p><strong className="text-white">{t("privacy.sec6.email")}</strong> privacy@direskill.com &bull; security@direskill.com</p>
            <p><strong className="text-white">{t("privacy.sec6.address")}</strong> {t("privacy.sec6.addressVal")}</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 px-6 text-center text-xs text-zinc-500">
        <p>{t("privacy.footer")}</p>
      </footer>
    </div>
  );
}
