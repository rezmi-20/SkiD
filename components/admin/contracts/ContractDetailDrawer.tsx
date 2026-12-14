"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  User,
  Wrench,
  CheckCircle2,
  Clock,
  Download,
  PenTool,
  Loader2,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  verifyContractIntegrity,
  type IntegrityRolePerspective,
  type IntegrityVerificationResult,
} from "@/lib/actions/contract-integrity";

export interface ContractDrawerItem {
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
  amount?: number | null;
  status?: string | null;
  termsStatus?: string | null;
  workLocation?: string | null;
  createdAt?: string | null;
}

interface ContractDetailDrawerProps {
  contract: ContractDrawerItem | null;
  isOpen: boolean;
  onClose: () => void;
  onDownloadPdf?: (contractId: string, jobTitle?: string) => void;
  isDownloading?: boolean;
}

export function ContractDetailDrawer({
  contract,
  isOpen,
  onClose,
  onDownloadPdf,
  isDownloading,
}: ContractDetailDrawerProps) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [rolePerspective, setRolePerspective] = useState<IntegrityRolePerspective>("admin");
  const [verifyingHash, setVerifyingHash] = useState(false);
  const [verifyResult, setVerifyResult] = useState<IntegrityVerificationResult | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setVerifyResult(null);
  }, [contract?.id]);

  const handleVerifyIntegrity = async (selectedRole: IntegrityRolePerspective = rolePerspective) => {
    if (!contract) return;
    setRolePerspective(selectedRole);
    setVerifyingHash(true);
    try {
      const res = await verifyContractIntegrity({
        contractIdOrHash: contract.id,
        submittedHash: contract.documentHash || undefined,
        rolePerspective: selectedRole,
      });
      setVerifyResult(res);
    } finally {
      setVerifyingHash(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !contract || !mounted) return null;

  const isExecuted = Boolean(contract.signedAt);
  const clientSigned = Boolean(contract.clientSignedAt);
  const workerSigned = Boolean(contract.workerSignedAt);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Slide-out Sheet - Unboxed Clean Design */}
      <div className="relative w-full max-w-lg bg-card border-l border-border h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="p-6 border-b border-border flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                {t("admin.contracts.drawer.contract")} #{contract.id.slice(0, 8)}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  isExecuted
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
            <h2 className="text-base font-bold text-foreground line-clamp-1">
              {contract.jobTitle || "Job Agreement"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body - Unwrapped & Clean Layout */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {/* Escrow Value Hero */}
          <div className="flex items-baseline justify-between pb-4 border-b border-border">
            <div>
              <span className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                {t("admin.contracts.drawer.escrowHero")}
              </span>
              <p className="text-3xl font-bold font-mono text-foreground mt-1">
                ETB {Number(contract.amount || 0).toLocaleString()}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-muted-foreground">{t("admin.contracts.drawer.custodyStatus")}</span>
              <p className="text-xs font-bold text-foreground mt-0.5">
                {isExecuted ? t("admin.contracts.drawer.committed") : t("admin.contracts.drawer.draft")}
              </p>
            </div>
          </div>

          {/* Bipartite Digital Signatures - Unboxed List */}
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <PenTool className="w-4 h-4 text-accent" />
              <span>{t("admin.contracts.drawer.bipartiteSignatures")}</span>
            </span>

            <div className="divide-y divide-border/60">
              {/* Client Signature Row */}
              <div className="py-3 flex flex-col gap-1 first:pt-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-sky-500" />
                    <span className="font-semibold text-foreground text-xs">{contract.clientName}</span>
                    <span className="text-[10px] text-muted-foreground">({t("admin.contracts.drawer.employer")})</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      clientSigned ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {clientSigned ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    <span>{clientSigned ? t("admin.contracts.drawer.verifiedSigned") : t("admin.contracts.drawer.pendingSignature")}</span>
                  </span>
                </div>
                {contract.clientSignedAt ? (
                  <p className="text-[11px] font-mono text-muted-foreground pl-6">
                    Signed: {new Date(contract.clientSignedAt).toLocaleString()}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground pl-6 italic">
                    {t("admin.contracts.drawer.clientFaydaPrompt")}
                  </p>
                )}
              </div>

              {/* Artisan Signature Row */}
              <div className="py-3 flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-emerald-500" />
                    <span className="font-semibold text-foreground text-xs">{contract.workerName}</span>
                    <span className="text-[10px] text-muted-foreground">({t("admin.contracts.drawer.artisan")})</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      workerSigned ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {workerSigned ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    <span>{workerSigned ? t("admin.contracts.drawer.verifiedSigned") : t("admin.contracts.drawer.pendingSignature")}</span>
                  </span>
                </div>
                {contract.workerSignedAt ? (
                  <p className="text-[11px] font-mono text-muted-foreground pl-6">
                    Signed: {new Date(contract.workerSignedAt).toLocaleString()}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground pl-6 italic">
                    {t("admin.contracts.drawer.workerFaydaPrompt")}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Operational Details - Unboxed Key-Value List */}
          <div className="space-y-3 pt-2 border-t border-border">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
              {t("admin.contracts.drawer.metadata")}
            </span>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">{t("admin.contracts.drawer.termsAgreement")}:</span>
                <span className="font-semibold text-foreground capitalize">
                  {contract.termsStatus || t("admin.contracts.drawer.standardPlatformTerms")}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">{t("admin.contracts.drawer.workLocation")}:</span>
                <span className="font-medium text-foreground">
                  {contract.workLocation || "Dire Dawa Administration"}
                </span>
              </div>
              {contract.createdAt && (
                <div className="flex justify-between py-1 border-b border-border/40">
                  <span className="text-muted-foreground">{t("admin.contracts.drawer.initiated")}:</span>
                  <span className="font-mono text-muted-foreground">
                    {new Date(contract.createdAt).toLocaleDateString()}
                  </span>
                </div>
              )}
              {contract.signedAt && (
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">{t("admin.contracts.drawer.fullExecution")}:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                    {new Date(contract.signedAt).toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Cryptographic Hash & Role Integrity Inspector */}
          <div className="space-y-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>SHA-256 Integrity & Role View</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-secondary p-1 border border-border">
              {(["admin", "client", "worker"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleVerifyIntegrity(r)}
                  disabled={verifyingHash}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold capitalize transition cursor-pointer ${
                    rolePerspective === r
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r} View
                </button>
              ))}
            </div>

            {contract.documentHash && (
              <p className="font-mono text-[10px] break-all p-2.5 rounded-lg bg-secondary/40 border border-border text-muted-foreground select-all">
                {contract.documentHash}
              </p>
            )}

            <button
              type="button"
              onClick={() => handleVerifyIntegrity(rolePerspective)}
              disabled={verifyingHash}
              className="w-full py-2 px-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {verifyingHash ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>{verifyingHash ? "Checking Seal..." : "Verify SHA-256 Integrity"}</span>
            </button>

            {verifyResult && (
              <div
                className={`p-3 rounded-xl border text-[11px] space-y-2 ${
                  !verifyResult.success || verifyResult.integrityStatus === "HASH_MISMATCH"
                    ? "bg-destructive/10 border-destructive/30 text-destructive"
                    : verifyResult.integrityStatus === "VERIFIED_INTACT"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                }`}
              >
                {!verifyResult.success ? (
                  <p className="font-semibold">{verifyResult.error}</p>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="flex items-center gap-1">
                        {verifyResult.integrityStatus === "VERIFIED_INTACT" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        {verifyResult.integrityStatus.replaceAll("_", " ")}
                      </span>
                      <span className="uppercase text-[10px]">{verifyResult.roleView.viewerLabel}</span>
                    </div>
                    <p>{verifyResult.summaryMessage}</p>
                    <div className="pt-1 border-t border-current/15 space-y-1 text-[10px]">
                      <div className="flex justify-between gap-2">
                        <span>Visible Location ({verifyResult.rolePerspective}):</span>
                        <span className="font-bold text-right">{verifyResult.roleView.workLocation}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>PDF Seal Stored:</span>
                        <span className="font-bold">{verifyResult.pdfStored ? "Yes" : "No"}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Active Dispute Hold:</span>
                        <span className="font-bold">{verifyResult.roleView.hasActiveDispute ? "Yes" : "No"}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-border flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition cursor-pointer"
          >
            {t("admin.contracts.drawer.close")}
          </button>

          <button
            type="button"
            disabled={isDownloading}
            onClick={() => onDownloadPdf && onDownloadPdf(contract.id, contract.jobTitle)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-foreground hover:opacity-90 text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-60"
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>
              {isDownloading ? t("admin.contracts.drawer.verifyingAccess") : t("admin.contracts.drawer.downloadPdf")}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
