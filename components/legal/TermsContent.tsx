"use client";

import React from "react";
import Link from "next/link";
import { Scale, ArrowLeft, Shield, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function TermsContent() {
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
            <span className="text-emerald-400 font-semibold">{t("legal.nav.terms")}</span>
            <span>&bull;</span>
            <Link href="/privacy" className="hover:text-white transition-colors">{t("legal.nav.privacy")}</Link>
            <span>&bull;</span>
            <Link href="/cookies" className="hover:text-white transition-colors">{t("legal.nav.cookies")}</Link>
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <section className="border-b border-white/5 bg-gradient-to-b from-white/[0.02] to-transparent py-16 px-6">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
            <Scale className="w-3.5 h-3.5" />
            <span>{t("terms.badge")}</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white">
            {t("terms.title")}
          </h1>
          <p className="text-zinc-400 text-sm md:text-base max-w-2xl leading-relaxed">
            {t("terms.subtitle")}
          </p>
          <div className="text-xs text-zinc-500 pt-2 flex items-center gap-3">
            <span>{t("terms.effective")}</span>
            <span>&bull;</span>
            <span>{t("terms.capstone")}</span>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-12 leading-relaxed text-sm text-zinc-300">
        {/* Section 1 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">1</span>
            {t("terms.sec1.title")}
          </h2>
          <p>{t("terms.sec1.body")}</p>
        </section>

        {/* Section 2 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">2</span>
            {t("terms.sec2.title")}
          </h2>
          <p>{t("terms.sec2.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li><strong className="text-zinc-200">{t("terms.sec2.li1Title")}</strong> {t("terms.sec2.li1Body")}</li>
            <li><strong className="text-zinc-200">{t("terms.sec2.li2Title")}</strong> {t("terms.sec2.li2Body")}</li>
            <li><strong className="text-zinc-200">{t("terms.sec2.li3Title")}</strong> {t("terms.sec2.li3Body")}</li>
          </ul>
        </section>

        {/* Section 3 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">3</span>
            {t("terms.sec3.title")}
          </h2>
          <p>{t("terms.sec3.intro")}</p>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-medium text-xs">
              <Shield className="w-4 h-4" />
              <span>{t("terms.sec3.badge")}</span>
            </div>
            <p className="text-zinc-400 text-xs leading-relaxed">
              {t("terms.sec3.body")}
            </p>
          </div>
        </section>

        {/* Section 4 */}
        <section id="contract-terms" className="space-y-3 scroll-mt-24">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">4</span>
            {t("terms.sec4.title")}
          </h2>
          <p>{t("terms.sec4.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li>{t("terms.sec4.li1")}</li>
            <li>{t("terms.sec4.li2")}</li>
          </ul>
        </section>

        {/* Section 5 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">5</span>
            {t("terms.sec5.title")}
          </h2>
          <p>{t("terms.sec5.intro")}</p>
          <div className="p-4 rounded-2xl bg-emerald-500/[0.03] border border-emerald-500/10 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t("terms.sec5.boxTitle")}</span>
            </div>
            <p className="text-zinc-400">{t("terms.sec5.boxBody")}</p>
          </div>
        </section>

        {/* Section 6 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">6</span>
            {t("terms.sec6.title")}
          </h2>
          <p>{t("terms.sec6.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li>{t("terms.sec6.li1")}</li>
            <li>{t("terms.sec6.li2")}</li>
            <li>{t("terms.sec6.li3")}</li>
          </ul>
        </section>

        {/* Section 7 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">7</span>
            {t("terms.sec7.title")}
          </h2>
          <p>{t("terms.sec7.intro")}</p>
          <ul className="list-disc list-inside space-y-2 text-zinc-400 pl-2">
            <li>{t("terms.sec7.li1")}</li>
            <li>{t("terms.sec7.li2")}</li>
            <li>{t("terms.sec7.li3")}</li>
            <li>{t("terms.sec7.li4")}</li>
          </ul>
        </section>

        {/* Section 8 */}
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs text-emerald-400 font-mono">8</span>
            {t("terms.sec8.title")}
          </h2>
          <p>{t("terms.sec8.intro")}</p>
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-xs space-y-1 text-zinc-400">
            <p><strong className="text-white">{t("terms.sec8.inst")}</strong> {t("terms.sec8.instVal")}</p>
            <p><strong className="text-white">{t("terms.sec8.proj")}</strong> {t("terms.sec8.projVal")}</p>
            <p><strong className="text-white">{t("terms.sec8.email")}</strong> support@direskill.com &bull; legal@direskill.com</p>
            <p><strong className="text-white">{t("terms.sec8.loc")}</strong> {t("terms.sec8.locVal")}</p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 px-6 text-center text-xs text-zinc-500">
        <p>{t("terms.footer")}</p>
      </footer>
    </div>
  );
}
