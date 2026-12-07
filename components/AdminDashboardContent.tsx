"use client";

import { useLanguage } from "@/context/LanguageContext";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useTransition } from "react";
import { toggleWorkerVerification } from "@/lib/actions/admin";
import { authClient } from "@/lib/auth/client";
import { useFeedback } from "@/components/ui/feedback";
import { SidebarWaveBackdrop } from "@/components/admin/SidebarWaveBackdrop";

interface AdminDashboardContentProps {
  adminName: string;
  stats: {
    totalWorkers: number;
    pendingVerifications: number;
    activeContracts: number;
    completedJobsThisMonth: number;
    totalDisputes: number;
  };
  unverifiedWorkers: any[];
  activityFeed: any[];
}

export default function AdminDashboardContent({ 
  adminName, 
  stats, 
  unverifiedWorkers: initialWorkers, 
  activityFeed 
}: AdminDashboardContentProps) {
  const { t } = useLanguage();
  const { toast } = useFeedback();
  const [workers, setWorkers] = useState(initialWorkers);
  const [isPending, startTransition] = useTransition();
  const [currentDate, setCurrentDate] = useState("");

  useEffect(() => {
    setCurrentDate(new Date().toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    }));
  }, []);

  const handleAction = async (userId: string, approve: boolean) => {
    startTransition(async () => {
      const result = await toggleWorkerVerification(userId, approve);
      if (result.success) {
        setWorkers(prev => prev.filter(w => w.user_id !== userId));
        toast.success(approve ? t("adminExtra.dash.approvedToast") : t("adminExtra.dash.updatedToast"));
      } else {
        toast.error(t("admin.dashboard.updateStatusFailed" as any));
      }
    });
  };

  return (
    <div className="flex flex-col gap-10 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full max-w-full pb-20">
      
      {/* ── Top Header ── */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 px-1">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
             <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary bg-primary/10 px-3 py-1 rounded-full">
                {t("admin.dashboard.legacyCommandCenter" as any)}
             </span>
             <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                {currentDate}
             </span>
          </div>
          <h1 className="text-[32px] md:text-[48px] font-black text-on-surface leading-tight tracking-tighter">
            {t("dashboard.welcome" as any)} <span className="text-primary italic">{adminName}</span>
          </h1>
        </div>

        <button 
          onClick={async () => {
            try {
              // 1. Ask Neon to revoke the session server-side
              await authClient.signOut();
            } catch (_) {}
            // 2. Force-clear all cookies via our server route
            await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
            // 3. Hard-navigate to login with logout flag to skip session re-check
            window.location.href = "/login?logout=1";
          }}
          className="flex items-center gap-3 px-6 py-3 bg-surface-container-high border border-surface-container-highest rounded-2xl text-secondary hover:bg-secondary hover:text-on-secondary transition-all group active:scale-95"
        >
          <span className="text-xs font-black uppercase tracking-[0.2em]">{t("admin.exitSystem" as any)}</span>
          <span className="material-symbols-outlined text-[20px] group-hover:translate-x-1 transition-transform">logout</span>
        </button>
      </header>

      {/* ── Overview Statistics Cards (Top Row) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: t("admin.metric.totalWorkers" as any), value: stats.totalWorkers, icon: "engineering", color: "text-primary", bg: "bg-primary/10" },
          { label: t("admin.metric.pendingVerif" as any), value: stats.pendingVerifications, icon: "fingerprint", color: "text-secondary", bg: "bg-secondary/10" },
          { label: t("admin.metric.activeContracts" as any), value: stats.activeContracts, icon: "description", color: "text-primary", bg: "bg-primary/10" },
          { label: t("admin.metric.jobsMonth" as any), value: stats.completedJobsThisMonth, icon: "task_alt", color: "text-secondary", bg: "bg-secondary/10" },
          { label: t("admin.metric.disputes" as any), value: stats.totalDisputes, icon: "gavel", color: "text-error", bg: "bg-error/10" },
        ].map((kpi, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="bg-surface-container-lowest border border-surface-container-highest/50 p-6 rounded-[2rem] shadow-sm group hover:border-primary/30 transition-all relative overflow-hidden"
          >
             <SidebarWaveBackdrop
               variant={i % 2 === 1 ? "brand" : "admin"}
               className="h-16 opacity-35 dark:opacity-20"
             />
             <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity ${kpi.color}`}>
                <span className="material-symbols-outlined text-[48px]">{kpi.icon}</span>
             </div>
             <p className="text-[32px] font-black text-on-surface tracking-tighter relative z-10">{kpi.value}</p>
             <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-[0.15em] mt-1 relative z-10">{kpi.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
         
         {/* ── Pending Worker Verifications (Main Column) ── */}
         <section className="lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between px-1">
               <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary">verified_user</span>
                  <h2 className="text-xs font-black uppercase tracking-[0.2em] text-on-surface">{t("admin.dashboard.identityAuditQueue" as any)}</h2>
               </div>
               <span className="bg-primary/10 text-primary px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                  {workers.length} {t("admin.common.pending" as any)}
               </span>
            </div>

            <div className="bg-surface-container-lowest border border-surface-container-highest rounded-[2.5rem] overflow-hidden shadow-xl border-opacity-50">
               {workers.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low/50">
                          <th className="p-6 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{t("admin.workers" as any)}</th>
                          <th className="p-6 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{t("admin.dashboard.contactSkills" as any)}</th>
                          <th className="p-6 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{t("admin.dashboard.faydaId" as any)}</th>
                          <th className="p-6 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">{t("admin.verification.actions" as any)}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-container">
                        <AnimatePresence mode="popLayout">
                          {workers.map((w) => (
                            <motion.tr 
                              key={w.user_id}
                              layout
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0, x: -20 }}
                              className="group hover:bg-surface-container-low transition-colors"
                            >
                              <td className="p-6">
                                <div className="flex items-center gap-4">
                                  <div className="w-12 h-12 rounded-2xl bg-surface-container-high border border-surface-container-highest flex items-center justify-center text-primary font-black shadow-inner overflow-hidden">
                                    {w.avatar_url ? (
                                      <img src={w.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      w.full_name.charAt(0)
                                    )}
                                  </div>
                                  <div className="flex flex-col">
                                    <p className="font-black text-on-surface tracking-tight group-hover:text-primary transition-colors">
                                      {w.full_name}
                                    </p>
                                    <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                                      ID: {w.user_id.slice(0, 8)}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="p-6">
                                <div className="flex flex-col gap-2">
                                  <div className="flex items-center gap-2 text-on-surface-variant">
                                    <span className="material-symbols-outlined text-[16px]">call</span>
                                    <span className="text-xs font-bold">{w.phone || t("admin.dashboard.noPhone" as any)}</span>
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    {w.skills?.slice(0, 2).map((s: string) => (
                                      <span key={s} className="px-2 py-0.5 bg-surface-container-highest text-on-surface rounded text-[9px] font-black uppercase tracking-tighter">
                                        {s}
                                      </span>
                                    ))}
                                    {w.skills?.length > 2 && <span className="text-[9px] font-black text-on-surface-variant">+{w.skills.length - 2}</span>}
                                  </div>
                                </div>
                              </td>
                              <td className="p-6">
                                {w.has_document ? (
                                  <Link href={`/admin/verify/${w.user_id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-outline-variant px-3 text-xs font-bold text-on-surface-variant hover:bg-surface-container-high">
                                    <span className="material-symbols-outlined text-[16px]">lock</span>
                                    {t("adminExtra.dash.protected")}
                                  </Link>
                                ) : <span className="text-xs text-on-surface-variant">{t("adminExtra.common.noDocument")}</span>}
                              </td>
                              <td className="p-6 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button 
                                    onClick={() => handleAction(w.user_id, true)}
                                    disabled={isPending}
                                    className="w-10 h-10 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-on-primary transition-all flex items-center justify-center shadow-lg shadow-primary/5 active:scale-90 disabled:opacity-50"
                                    title={t("admin.dashboard.approveWorker" as any)}
                                  >
                                    <span className="material-symbols-outlined text-[20px] font-bold">check_circle</span>
                                  </button>
                                  <button 
                                    onClick={() => handleAction(w.user_id, false)}
                                    disabled={isPending}
                                    className="w-10 h-10 rounded-xl bg-secondary/10 text-secondary hover:bg-secondary hover:text-on-secondary transition-all flex items-center justify-center shadow-lg shadow-secondary/5 active:scale-90 disabled:opacity-50"
                                    title={t("admin.dashboard.rejectWorker" as any)}
                                  >
                                    <span className="material-symbols-outlined text-[20px] font-bold">cancel</span>
                                  </button>
                                </div>
                              </td>
                            </motion.tr>
                          ))}
                        </AnimatePresence>
                      </tbody>
                    </table>
                  </div>
               ) : (
                  <div className="relative overflow-hidden py-24 text-center">
                     <SidebarWaveBackdrop variant="brand" className="h-32 opacity-50 dark:opacity-30" />
                     <div className="relative z-10 space-y-4">
                       <div className="w-20 h-20 bg-primary/5 rounded-full flex items-center justify-center mx-auto">
                          <span className="material-symbols-outlined text-primary text-[40px] animate-pulse">verified</span>
                       </div>
                       <div className="space-y-1">
                          <p className="text-sm font-black text-on-surface uppercase tracking-widest">{t("admin.dashboard.queueClear" as any)}</p>
                          <p className="text-xs text-on-surface-variant">{t("admin.dashboard.queueClearDesc" as any)}</p>
                       </div>
                     </div>
                  </div>
               )}
            </div>
         </section>

         {/* ── Side Actions & Activity ── */}
         <aside className="space-y-8">
            
            {/* Quick Actions */}
            <section className="space-y-4">
               <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-on-surface-variant px-1">{t("admin.quickActions" as any)}</h2>
               <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: t("admin.dashboard.verifyWorkers" as any), icon: "how_to_reg", color: "bg-primary text-on-primary" },
                    { label: t("admin.disputes" as any), icon: "gavel", color: "bg-surface-container-high text-on-surface" },
                    { label: t("admin.reports" as any), icon: "bar_chart", color: "bg-surface-container-high text-on-surface" },
                    { label: t("admin.settings" as any), icon: "settings", color: "bg-surface-container-high text-on-surface" },
                  ].map((btn, i) => (
                    <button 
                      key={i}
                      className={`flex flex-col items-center justify-center gap-3 p-5 rounded-[2rem] border border-surface-container-highest transition-all hover:scale-105 active:scale-95 ${btn.color}`}
                    >
                      <span className="material-symbols-outlined text-[24px]">{btn.icon}</span>
                      <span className="text-[9px] font-black uppercase tracking-widest text-center">{btn.label}</span>
                    </button>
                  ))}
               </div>
            </section>

            {/* Activity Feed */}
            <section className="space-y-4">
               <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-on-surface-variant px-1">{t("admin.activity.title" as any)}</h2>
               <div className="bg-surface-container-low border border-surface-container-highest rounded-[2.5rem] p-6 space-y-6">
                  {activityFeed.length > 0 ? (
                    <div className="space-y-6 relative">
                       {/* Timeline Line */}
                       <div className="absolute left-[11px] top-2 bottom-2 w-[2px] bg-surface-container-highest" />
                       
                       {activityFeed.map((item, i) => (
                         <div key={i} className="flex gap-4 relative z-10">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center ring-4 ring-surface-container-low ${
                              item.type === 'user_signup' ? 'bg-primary text-on-primary' : 'bg-secondary text-on-secondary'
                            }`}>
                               <span className="material-symbols-outlined text-[14px]">
                                 {item.type === 'user_signup' ? 'person_add' : 'work'}
                               </span>
                            </div>
                            <div className="flex flex-col gap-0.5">
                               <p className="text-[11px] font-black text-on-surface tracking-tight leading-tight">
                                  {item.type === 'user_signup' ? t("admin.dashboard.newRegistration" as any) : t("admin.dashboard.activity.jobPosted" as any)}
                               </p>
                               <p className="text-[10px] text-on-surface-variant font-medium truncate max-w-[150px]">
                                  {item.title}
                               </p>
                               <p className="text-[9px] text-on-surface-variant font-bold uppercase tracking-tighter mt-0.5">
                                  {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                               </p>
                            </div>
                         </div>
                       ))}
                    </div>
                  ) : (
                    <p className="text-[10px] italic text-on-surface-variant text-center py-4">{t("admin.dashboard.noRecentActivityDetected" as any)}</p>
                  )}
                  <button className="w-full py-3 rounded-xl border border-surface-container-highest text-[10px] font-black uppercase tracking-widest text-on-surface-variant hover:bg-surface-container-high transition-colors">
                     {t("admin.dashboard.viewAllLogs" as any)}
                  </button>
               </div>
            </section>
         </aside>
      </div>

    </div>
  );
}
