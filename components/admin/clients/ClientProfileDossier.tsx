"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  ArrowLeft,
  DollarSign,
  FileText,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Mail,
  Phone,
  Calendar,
  Ban,
  Bell,
  CheckCircle2,
  AlertTriangle,
  User,
  ExternalLink,
  MessageSquare,
} from "lucide-react";
import { setSuspendedStatus } from "@/lib/actions/super-admin";
import { sendClientVerificationReminder } from "@/lib/client-verification-reminders";
import { useLanguage } from "@/context/LanguageContext";

interface ClientJobItem {
  id: string;
  title: string;
  workerName: string;
  amount: number;
  status: string;
  createdAt: string;
}

interface ClientData {
  userId: string;
  fullName: string;
  email: string;
  phone?: string | null;
  isVerified: boolean;
  isSuspended: boolean;
  verificationStatus: string;
  finLast4?: string | null;
  createdAt: string;
  totalSpent: number;
  totalJobs: number;
  activeContracts: number;
  reminderCount: number;
  lastReminderAt?: string | null;
}

interface Props {
  client: ClientData;
  jobs: ClientJobItem[];
  canSuspendAccount?: boolean;
  canSendReminder?: boolean;
  canDirectMessage?: boolean;
}

export function ClientProfileDossier({
  client,
  jobs,
  canSuspendAccount = true,
  canSendReminder = false,
  canDirectMessage = false,
}: Props) {
  const { t, dateLocale } = useLanguage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [actionMessage, setActionMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const getInitials = (name: string) => {
    const parts = name.trim().split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  const isReminderCoolingDown = client.lastReminderAt
    ? Date.now() - new Date(client.lastReminderAt).getTime() < 86_400_000
    : false;
  const isReminderEligible =
    canSendReminder &&
    !client.isVerified &&
    !client.isSuspended &&
    ["not_started", "rejected", "revoked", "incomplete"].includes(client.verificationStatus);

  const handleToggleSuspension = () => {
    setActionMessage(null);
    startTransition(async () => {
      const result = await setSuspendedStatus(client.userId, !client.isSuspended);
      if (result.success) {
        setActionMessage({ text: client.isSuspended ? t("adminExtra.dossier.reactivated") : t("adminExtra.dossier.suspended") });
        router.refresh();
      } else {
        setActionMessage({ text: result.error || t("adminExtra.users.suspendFailToast"), error: true });
      }
    });
  };

  const handleSendReminder = () => {
    setActionMessage(null);
    startTransition(async () => {
      const result = await sendClientVerificationReminder(client.userId);
      if (result.success) {
        setActionMessage({ text: t("adminExtra.clientVerif.reminderSent") });
        router.refresh();
      } else {
        setActionMessage({ text: result.error || "Failed to send reminder", error: true });
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* ── Top Navigation Link ── */}
      <div>
        <Link
          href="/admin/clients"
          className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>{t("adminExtra.dossier.backClients")}</span>
        </Link>
      </div>

      {/* ── Flush Header (Unwrapped) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar className="size-16 bg-secondary border border-border">
            <AvatarFallback className="bg-accent text-accent-foreground text-xl font-bold">
              {getInitials(client.fullName)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground">
                {client.fullName}
              </h1>
              <Badge variant="outline" className="text-xs">
                {t("common.role.client")}
              </Badge>
              <Badge
                className={
                  client.isSuspended
                    ? "bg-destructive/10 text-destructive border-destructive/20"
                    : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                }
              >
                {client.isSuspended ? t("adminExtra.common.suspended") : t("adminExtra.common.active")}
              </Badge>
              <Badge
                className={
                  client.isVerified
                    ? "bg-accent/20 text-accent border-accent/30"
                    : "bg-muted text-muted-foreground border-border"
                }
              >
                {client.isVerified ? t("adminExtra.common.faydaVerified") : t("adminExtra.common.pendingKyc")}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                {client.email}
              </span>
              <span className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" />
                +251 {client.phone || t("adminExtra.common.noPhone")}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(client.createdAt).toLocaleDateString(dateLocale)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {canDirectMessage && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/admin/messages?userId=${client.userId}`}>
                <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
                Message Client
              </Link>
            </Button>
          )}
          {isReminderEligible && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleSendReminder}
              disabled={isPending || isReminderCoolingDown}
            >
              <Bell className="w-3.5 h-3.5 mr-1.5" />
              {isReminderCoolingDown ? t("adminExtra.common.reminderSentRecently") : t("adminExtra.common.sendKycReminder")}
            </Button>
          )}

          {canSuspendAccount && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleToggleSuspension}
              disabled={isPending}
              className={
                client.isSuspended
                  ? "text-emerald-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                  : "text-destructive hover:text-destructive hover:bg-destructive/10"
              }
            >
              <Ban className="w-3.5 h-3.5 mr-1.5" />
              {client.isSuspended ? t("adminExtra.dossier.reactivateAcc") : t("adminExtra.dossier.suspendAcc")}
            </Button>
          )}
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            actionMessage.error
              ? "bg-destructive/10 border-destructive/20 text-destructive"
              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {actionMessage.error ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* ── 4 Key Performance Metrics (Matching customers.tsx) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">{t("adminExtra.dossier.totalEscrowSpent")}</p>
              <p className="text-xl sm:text-2xl font-bold font-mono text-accent mt-1">
                ETB {client.totalSpent.toLocaleString()}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">{t("adminExtra.dossier.jobsPosted")}</p>
              <p className="text-xl sm:text-2xl font-bold font-mono text-foreground mt-1">
                {client.totalJobs}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-secondary text-foreground flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">{t("adminExtra.dossier.activeContracts")}</p>
              <p className="text-xl sm:text-2xl font-bold font-mono text-foreground mt-1">
                {client.activeContracts}
              </p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-secondary text-foreground flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">{t("adminExtra.dossier.accountStanding")}</p>
              <p
                className={`text-xl sm:text-2xl font-bold font-mono mt-1 ${
                  client.isSuspended ? "text-destructive" : "text-emerald-500"
                }`}
              >
                {client.isSuspended ? t("adminExtra.common.suspended") : t("adminExtra.dossier.goodStanding")}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                client.isSuspended ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-500"
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── 2-Column Unwrapped Dossier Grid ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Personnel & Verification Record */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">{t("adminExtra.dossier.clientInfo")}</CardTitle>
              <CardDescription>{t("adminExtra.dossier.clientInfoDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div>
                <span className="text-muted-foreground block font-medium">{t("adminExtra.dossier.employerName")}</span>
                <p className="text-sm font-semibold text-foreground mt-0.5">{client.fullName}</p>
              </div>

              <div>
                <span className="text-muted-foreground block font-medium">{t("adminExtra.dossier.contactEmail")}</span>
                <p className="text-sm font-medium text-foreground mt-0.5">{client.email}</p>
              </div>

              <div>
                <span className="text-muted-foreground block font-medium">{t("adminExtra.dossier.phoneNum")}</span>
                <p className="text-sm font-medium text-foreground mt-0.5">
                  +251 {client.phone || t("common.notRecorded")}
                </p>
              </div>

              <div>
                <span className="text-muted-foreground block font-medium">{t("adminExtra.queue.col.faydaId")}</span>
                <p className="text-sm font-mono font-medium text-foreground mt-0.5">
                  {client.finLast4 ? `•••• •••• •••• ${client.finLast4}` : t("adminExtra.common.noFinProvided")}
                </p>
              </div>

              <div>
                <span className="text-muted-foreground block font-medium">{t("adminExtra.dossier.kycSent")}</span>
                <p className="text-sm font-medium text-foreground mt-0.5">
                  {client.reminderCount}
                  {client.lastReminderAt && ` (${new Date(client.lastReminderAt).toLocaleDateString(dateLocale)})`}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">{t("adminExtra.dossier.govPerms")}</CardTitle>
              <CardDescription>{t("adminExtra.dossier.govPermsDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-border">
                <span className="text-muted-foreground">{t("adminExtra.catMgr.col.status")}</span>
                <span
                  className={`font-semibold ${
                    client.isSuspended ? "text-destructive" : "text-emerald-500"
                  }`}
                >
                  {client.isSuspended ? t("adminExtra.dossier.suspendedByAdmin") : t("adminExtra.dossier.activeFull")}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border">
                <span className="text-muted-foreground">{t("adminExtra.dossier.escrowAccess")}</span>
                <span
                  className={`font-semibold ${
                    client.isVerified ? "text-emerald-500" : "text-amber-500"
                  }`}
                >
                  {client.isVerified ? t("adminExtra.dossier.fullUnrestricted") : t("adminExtra.dossier.pendingVerif")}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground">{t("adminExtra.dossier.accountUuid")}</span>
                <span className="font-mono text-[11px] text-muted-foreground truncate max-w-[150px]">
                  {client.userId}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Jobs & Contracts History */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold">{t("adminExtra.dossier.jobsPostedContracts")}</CardTitle>
                <CardDescription>{t("adminExtra.dossier.jobsPostedDesc")}</CardDescription>
              </div>
              <span className="text-xs text-muted-foreground font-mono">
                {jobs.length}
              </span>
            </CardHeader>
            <CardContent className="p-0">
              {jobs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-y border-border bg-secondary/30 text-muted-foreground">
                        <th className="py-2.5 px-4 font-medium">{t("adminExtra.dossier.col.jobTitle")}</th>
                        <th className="py-2.5 px-4 font-medium">{t("adminExtra.dossier.col.assignedArtisan")}</th>
                        <th className="py-2.5 px-4 font-medium">{t("adminExtra.dossier.col.escrowValue")}</th>
                        <th className="py-2.5 px-4 font-medium">{t("adminExtra.catMgr.col.status")}</th>
                        <th className="py-2.5 px-4 font-medium">{t("adminExtra.dossier.col.created")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {jobs.map((job) => (
                        <tr key={job.id} className="hover:bg-secondary/20 transition-colors">
                          <td className="py-3 px-4 font-semibold text-foreground">
                            {job.title}
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {job.workerName}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-accent">
                            {job.amount > 0 ? `ETB ${job.amount.toLocaleString()}` : "Pending Bid"}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              className={
                                job.status === "completed"
                                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                  : job.status === "in_progress" || job.status === "funded"
                                  ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                  : "bg-secondary text-muted-foreground border-border"
                              }
                            >
                              {job.status.replaceAll("_", " ")}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {job.createdAt
                              ? new Date(job.createdAt).toLocaleDateString()
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center space-y-2">
                  <FileText className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
                  <p className="text-sm font-medium text-foreground">{t("adminExtra.dossier.noJobsPosted")}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("adminExtra.dossier.noJobsPostedDesc")}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

