"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  FileText,
  Download,
  CheckCircle2,
  Clock,
  X,
  ExternalLink,
  ShieldCheck,
  User,
  Wrench,
  LayoutGrid,
  Table as TableIcon,
  Eye,
  MapPin,
  Calendar,
  Fingerprint,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import FadeContent from "@/components/ui/fade-content";
import { Card, CardContent } from "@/components/ui/card";
import { SidebarWaveBackdrop } from "./SidebarWaveBackdrop";
import { cn } from "@/lib/utils";
import { computeContractsSummary, filterContracts, triggerCsvDownload } from "@/lib/admin-analytics";
import { triggerXlsxDownload } from "@/lib/xlsx-export";
import { ContractDetailDrawer, ContractDrawerItem } from "./contracts/ContractDetailDrawer";
import { CopyBadge } from "./ui/CopyBadge";
import { AdminUnauthorizedNoticeModal, UnauthorizedNoticeData } from "@/components/admin/modals/AdminUnauthorizedNoticeModal";
import {
  verifyContractIntegrity,
  type IntegrityRolePerspective,
  type IntegrityVerificationResult,
} from "@/lib/actions/contract-integrity";

export interface ContractData {
  id: string;
  jobId?: string | null;
  jobTitle: string;
  clientName: string;
  workerName: string;
  clientSignedAt: string | null;
  workerSignedAt: string | null;
  signedAt: string | null;
  pdfUrl: string | null;
  documentHash?: string | null;
  amount?: number;
  status?: string | null;
  termsStatus?: string | null;
  workLocation?: string | null;
  createdAt?: string | null;
}

interface Props {
  initialContracts: ContractData[];
}

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function ContractsOversightClient({ initialContracts }: Props) {
  const { t } = useLanguage();
  const [contracts] = useState<ContractData[]>(initialContracts);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "executed" | "pending">("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [drawerContract, setDrawerContract] = useState<ContractDrawerItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<UnauthorizedNoticeData | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [hashLookup, setHashLookup] = useState("");
  const [submittedHashCheck, setSubmittedHashCheck] = useState("");
  const [rolePerspective, setRolePerspective] = useState<IntegrityRolePerspective>("admin");
  const [verifyingIntegrity, setVerifyingIntegrity] = useState(false);
  const [integrityReport, setIntegrityReport] = useState<IntegrityVerificationResult | null>(null);

  const runIntegrityCheck = async (
    targetIdOrHash = hashLookup,
    roleOverride: IntegrityRolePerspective = rolePerspective,
  ) => {
    if (!targetIdOrHash.trim()) return;
    setRolePerspective(roleOverride);
    setVerifyingIntegrity(true);
    try {
      const res = await verifyContractIntegrity({
        contractIdOrHash: targetIdOrHash.trim(),
        submittedHash: submittedHashCheck.trim() || undefined,
        rolePerspective: roleOverride,
      });
      setIntegrityReport(res);
    } finally {
      setVerifyingIntegrity(false);
    }
  };

  const handleDownloadContract = async (contractId: string, jobTitle?: string) => {
    setDownloadingId(contractId);
    try {
      const res = await fetch(`/api/contracts/${contractId}/pdf`, {
        method: "GET",
        credentials: "include",
      });

      if (!res.ok) {
        let errorMsg = "You do not have administrative clearance to export this contract PDF, or the contract is awaiting required signatures.";
        try {
          const json = await res.json();
          if (json.message) errorMsg = json.message;
          else if (json.error) errorMsg = json.error;
        } catch {
          // fallback
        }

        setAuthNotice({
          isOpen: true,
          title: res.status === 401 ? t("adminExtra.contracts.authReq") : res.status === 403 ? t("adminExtra.contracts.accessRestr") : t("adminExtra.contracts.notice"),
          message: errorMsg,
          contractId,
        });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeTitle = (jobTitle || "contract").toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      a.download = `DireSkill_Contract_${safeTitle}_${contractId.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setAuthNotice({
        isOpen: true,
        title: t("adminExtra.contracts.netErr"),
        message: err?.message || t("adminExtra.contracts.netErrDesc"),
        contractId,
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const counts = useMemo(() => {
    const s = computeContractsSummary(contracts);
    return {
      all: s.total,
      executed: s.executed,
      pending: s.pending,
    };
  }, [contracts]);

  const totalEscrow = useMemo(() => computeContractsSummary(contracts).totalValue, [contracts]);

  const filtered = useMemo(
    () => filterContracts(contracts, { filter, query: search }),
    [contracts, search, filter],
  );

  const buildContractsExport = () => ({
    headers: ["Contract ID", "Job Title", "Client", "Worker", "Status", "Terms Status", "Location", "Signed At", "Created At"],
    rows: filtered.map((c) => [
      c.id,
      c.jobTitle || "—",
      c.clientName || "—",
      c.workerName || "—",
      c.signedAt ? "Executed" : c.status || "Pending",
      c.termsStatus || "—",
      c.workLocation || "—",
      c.signedAt ? new Date(String(c.signedAt)).toISOString().replace("T", " ").slice(0, 19) : "—",
      c.createdAt ? new Date(String(c.createdAt)).toISOString().replace("T", " ").slice(0, 19) : "—",
    ]),
  });

  const handleExportContractsCsv = () => {
    const { headers, rows } = buildContractsExport();
    triggerCsvDownload(
      `DireSkill_Contracts_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
  };

  const handleExportContractsXlsx = () => {
    const { headers, rows } = buildContractsExport();
    triggerXlsxDownload(
      `DireSkill_Contracts_${new Date().toISOString().slice(0, 10)}.xlsx`,
      "Contracts",
      headers,
      rows,
    );
  };

  const handleOpenDrawer = (c: ContractData) => {
    setDrawerContract(c);
    setIsDrawerOpen(true);
  };

  return (
    <FadeContent blur duration={0.3} className="space-y-6 w-full">
      {/* 1. Flush, Unboxed Header (deals.tsx style: No dots, no uppercase pill badges) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("admin.contracts.title")}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t("admin.contracts.desc")}
          </p>
        </div>

        {/* View Mode Switcher & Spreadsheet Export */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportContractsXlsx}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold transition shadow-xs disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportContractsCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold transition shadow-xs disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t("adminExtra.common.exportCsv")}</span>
          </button>

          <div className="flex items-center gap-1 bg-card p-1 rounded-xl border border-border shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${viewMode === "grid"
                  ? "bg-secondary text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
                }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{t("admin.contracts.view.agreements")}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${viewMode === "table"
                  ? "bg-secondary text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
                }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>{t("admin.contracts.view.table")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. 4 KPI Summary Cards (Click to cross-filter table) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          onClick={() => setFilter("all")}
          className={cn("relative overflow-hidden border-border bg-card shadow-xs cursor-pointer transition hover:border-accent/40", filter === "all" && "ring-1 ring-accent/40")}
        >
          <SidebarWaveBackdrop variant="admin" className="h-20 opacity-40 dark:opacity-22" />
          <CardContent className="relative z-10 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.contracts.kpi.total")}</p>
                <p className="text-2xl font-bold font-mono text-foreground mt-1">{counts.all}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("admin.contracts.kpi.totalDesc")}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-accent/10 text-accent flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setFilter("executed")}
          className={cn("relative overflow-hidden border-border bg-card shadow-xs cursor-pointer transition hover:border-emerald-500/40", filter === "executed" && "ring-1 ring-emerald-500/40")}
        >
          <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
          <CardContent className="relative z-10 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.contracts.kpi.executed")}</p>
                <p className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{counts.executed}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("admin.contracts.kpi.executedDesc")}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setFilter("pending")}
          className={cn("relative overflow-hidden border-border bg-card shadow-xs cursor-pointer transition hover:border-amber-500/40", filter === "pending" && "ring-1 ring-amber-500/40")}
        >
          <SidebarWaveBackdrop variant="admin" className="h-20 opacity-40 dark:opacity-22" />
          <CardContent className="relative z-10 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.contracts.kpi.pending")}</p>
                <p className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{counts.pending}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("admin.contracts.kpi.pendingDesc")}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-border bg-card shadow-xs">
          <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
          <CardContent className="relative z-10 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("admin.contracts.kpi.escrow")}</p>
                <p className="text-2xl font-bold font-mono text-foreground mt-1">ETB {totalEscrow.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("admin.contracts.kpi.escrowDesc")}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── 2b. Cryptographic SHA-256 Hash Integrity & Role Verifier ── */}
      <Card className="border-border bg-card shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                <Fingerprint className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">Contract SHA-256 Hash & Role Verifier</h2>
                <p className="text-xs text-muted-foreground">
                  Paste a Contract UUID or SHA-256 seal hash and select an inspection role to verify cryptographic integrity.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-xl bg-secondary p-1 border border-border self-start sm:self-auto">
              {(["admin", "client", "worker"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRolePerspective(r);
                    if (hashLookup.trim()) runIntegrityCheck(hashLookup, r);
                  }}
                  className={cn(
                    "px-3 py-1 rounded-lg text-xs font-bold capitalize transition cursor-pointer",
                    rolePerspective === r
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2.5">
            <input
              type="text"
              value={hashLookup}
              onChange={(e) => setHashLookup(e.target.value)}
              placeholder="Contract ID (UUID) or 64-char SHA-256 hash..."
              className="h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
            />
            <input
              type="text"
              value={submittedHashCheck}
              onChange={(e) => setSubmittedHashCheck(e.target.value)}
              placeholder="Optional: expected SHA-256 hash to compare..."
              className="h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => runIntegrityCheck()}
              disabled={verifyingIntegrity || !hashLookup.trim()}
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {verifyingIntegrity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{verifyingIntegrity ? "Verifying..." : "Verify Integrity"}</span>
            </button>
          </div>

          {integrityReport && (
            <div
              className={cn(
                "rounded-2xl border p-4 text-xs space-y-2.5",
                !integrityReport.success || integrityReport.integrityStatus === "HASH_MISMATCH"
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : integrityReport.integrityStatus === "VERIFIED_INTACT"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
              )}
            >
              {!integrityReport.success ? (
                <p className="font-semibold">{integrityReport.error}</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold">
                      {integrityReport.integrityStatus === "VERIFIED_INTACT" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {integrityReport.jobTitle} · {integrityReport.integrityStatus.replaceAll("_", " ")}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-card/80 border border-current/20">
                      {integrityReport.roleView.viewerLabel}
                    </span>
                  </div>
                  <p>{integrityReport.summaryMessage}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded-lg bg-card/70 border border-border">
                      <span className="text-[10px] text-muted-foreground block">Stored Seal SHA-256</span>
                      <span className="font-mono text-foreground break-all">{integrityReport.storedHash || "Not sealed"}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-card/70 border border-border">
                      <span className="text-[10px] text-muted-foreground block">Visible Location ({integrityReport.rolePerspective})</span>
                      <span className="font-semibold text-foreground">{integrityReport.roleView.workLocation}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-card/70 border border-border">
                      <span className="text-[10px] text-muted-foreground block">Parties & Signatures</span>
                      <span className="font-semibold text-foreground">
                        {integrityReport.roleView.clientName} ↔ {integrityReport.roleView.workerName}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-card/70 border border-border">
                      <span className="text-[10px] text-muted-foreground block">Amount & Standing</span>
                      <span className="font-mono font-bold text-foreground">
                        ETB {integrityReport.roleView.paymentAmount.toLocaleString()} ({integrityReport.contractStatus})
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Floating Search & Filter Toolbar (OUTSIDE cards/tables - strictly matching deals.tsx) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("admin.contracts.searchPlaceholder")}
            className="w-full h-9 pl-9 pr-8 rounded-lg bg-secondary border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: "all", label: t("admin.contracts.filter.all"), count: counts.all },
            { id: "executed", label: t("admin.contracts.filter.executed"), count: counts.executed },
            { id: "pending", label: t("admin.contracts.filter.pending"), count: counts.pending },
          ].map((item) => {
            const isSelected = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id as typeof filter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition flex items-center gap-1.5 cursor-pointer ${isSelected
                    ? "bg-accent text-accent-foreground font-bold shadow-xs"
                    : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                  }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${isSelected
                      ? "bg-accent-foreground/20 text-accent-foreground"
                      : "bg-muted text-muted-foreground"
                    }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Agreement Cards Grid vs Table View */}
      {viewMode === "grid" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const isExecuted = Boolean(c.signedAt);
            const clientSigned = Boolean(c.clientSignedAt);
            const workerSigned = Boolean(c.workerSignedAt);

            return (
              <div
                key={c.id}
                className="rounded-xl border border-border bg-card p-5 space-y-4 hover:border-accent/40 transition-all duration-200 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top row: Job title & Escrow amount */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <CopyBadge
                          value={c.id}
                          display={`#${c.id.slice(0, 8)}`}
                          label="contract ID"
                          className="bg-secondary border-border"
                        />
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${isExecuted
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            }`}
                        >
                          {isExecuted ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          <span>
                            {isExecuted ? t("admin.contracts.drawer.executed") : t("admin.contracts.drawer.awaiting")}
                          </span>
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-foreground line-clamp-1">{c.jobTitle}</h3>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-base text-foreground">
                        ETB {Number(c.amount || 0).toLocaleString()}
                      </p>
                      <span className="text-[10px] text-muted-foreground capitalize">
                        {c.status ? c.status.toLowerCase() : t("admin.contracts.active")}
                      </span>
                    </div>
                  </div>

                  {/* Bipartite Signature Rows - Clean Unboxed Design (NO pulsing dots) */}
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                      {t("admin.contracts.signingStatus")}
                    </span>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-secondary/50 border border-border/60">
                        <div className="flex items-center gap-2 truncate">
                          <User className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                          <span className="truncate text-xs font-medium text-foreground">{c.clientName}</span>
                          <span className="text-[10px] text-muted-foreground">({t("admin.contracts.drawer.employer")})</span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${clientSigned
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            }`}
                        >
                          {clientSigned ? t("admin.contracts.signed") : t("admin.contracts.pending")}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-secondary/50 border border-border/60">
                        <div className="flex items-center gap-2 truncate">
                          <Wrench className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate text-xs font-medium text-foreground">{c.workerName}</span>
                          <span className="text-[10px] text-muted-foreground">({t("admin.contracts.drawer.artisan")})</span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${workerSigned
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            }`}
                        >
                          {workerSigned ? t("admin.contracts.signed") : t("admin.contracts.pending")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Location & Metadata */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span>{c.workLocation || "Dire Dawa, ET"}</span>
                    </span>
                    {c.signedAt && (
                      <span className="font-mono text-[11px]">
                        {t("admin.contracts.table.signed")}: {formatDate(c.signedAt)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenDrawer(c)}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold border border-border transition cursor-pointer"
                  >
                    <Eye className="w-3 h-3 text-muted-foreground" />
                    <span>{t("admin.contracts.quickInspect")}</span>
                  </button>

                  <button
                    type="button"
                    disabled={downloadingId === c.id}
                    onClick={() => handleDownloadContract(c.id, c.jobTitle)}
                    className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent font-semibold border border-accent/20 transition cursor-pointer disabled:opacity-50"
                  >
                    <Download className={cn("w-3.5 h-3.5", downloadingId === c.id && "animate-spin")} />
                    <span>{downloadingId === c.id ? t("admin.contracts.drawer.verifyingAccess") : t("admin.contracts.downloadPdf")}</span>
                  </button>
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="relative overflow-hidden col-span-full py-16 text-center text-muted-foreground rounded-xl border border-dashed border-border bg-card px-4">
              <SidebarWaveBackdrop className="h-28 opacity-45 dark:opacity-25" />
              <div className="relative z-10">
                <FileText className="mx-auto h-8 w-8 opacity-40 mb-2" />
                <p className="text-xs font-semibold text-foreground">
                  {t("admin.contracts.noContracts")}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Table View */
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 text-[11px] uppercase font-semibold text-muted-foreground tracking-wider">
                  <th className="py-3 px-4">{t("admin.contracts.table.job")}</th>
                  <th className="py-3 px-4">{t("admin.contracts.table.client")}</th>
                  <th className="py-3 px-4">{t("admin.contracts.table.worker")}</th>
                  <th className="py-3 px-4">{t("admin.contracts.kpi.escrow")}</th>
                  <th className="py-3 px-4">{t("admin.contracts.table.status")}</th>
                  <th className="py-3 px-4 text-right">{t("admin.contracts.table.pdf")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((c) => {
                  const isExecuted = Boolean(c.signedAt);
                  const clientSigned = Boolean(c.clientSignedAt);
                  const workerSigned = Boolean(c.workerSignedAt);

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-secondary/30 transition-colors group"
                    >
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-foreground text-xs line-clamp-1">{c.jobTitle}</p>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            #{c.id.slice(0, 8)}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-foreground font-medium">{c.clientName}</span>
                          <span
                            className={`text-[9px] font-semibold px-1.5 py-0.2 rounded border ${clientSigned
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                              }`}
                          >
                            {clientSigned ? t("admin.contracts.signed") : t("admin.contracts.pending")}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-foreground font-medium">{c.workerName}</span>
                          <span
                            className={`text-[9px] font-semibold px-1.5 py-0.2 rounded border ${workerSigned
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                              }`}
                          >
                            {workerSigned ? t("admin.contracts.signed") : t("admin.contracts.pending")}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono font-bold text-foreground">
                        ETB {Number(c.amount || 0).toLocaleString()}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${isExecuted
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                            }`}
                        >
                          <span>{isExecuted ? t("admin.contracts.signed") : t("admin.contracts.pending")}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDrawer(c)}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold border border-border transition cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-muted-foreground" />
                            <span>{t("admin.contracts.quickInspect")}</span>
                          </button>

                          <button
                            type="button"
                            disabled={downloadingId === c.id}
                            onClick={() => handleDownloadContract(c.id, c.jobTitle)}
                            className="p-1.5 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent border border-accent/20 transition cursor-pointer disabled:opacity-50"
                            title={t("admin.contracts.downloadPdf")}
                          >
                            <Download className={cn("w-3.5 h-3.5", downloadingId === c.id && "animate-spin")} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-0">
                      <div className="relative overflow-hidden py-16 text-center text-muted-foreground px-4">
                        <SidebarWaveBackdrop className="h-28 opacity-45 dark:opacity-25" />
                        <div className="relative z-10">
                          <FileText className="mx-auto h-8 w-8 opacity-40 mb-2" />
                          <p className="text-xs font-semibold text-foreground">
                            {t("admin.contracts.noContracts")}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-out Review Sheet Drawer */}
      <ContractDetailDrawer
        contract={drawerContract}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onDownloadPdf={handleDownloadContract}
        isDownloading={Boolean(drawerContract && downloadingId === drawerContract.id)}
      />

      {/* Unauthorized / Access Notice Popup Dialog Modal */}
      <AdminUnauthorizedNoticeModal
        notice={authNotice}
        onClose={() => setAuthNotice(null)}
      />
    </FadeContent>
  );
}
