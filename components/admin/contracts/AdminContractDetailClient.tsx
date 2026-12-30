"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Fingerprint,
  Loader2,
  MapPin,
  PenTool,
  ShieldCheck,
  User,
  Wrench,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CopyBadge } from "@/components/admin/ui/CopyBadge";
import {
  verifyContractIntegrity,
  type IntegrityRolePerspective,
  type IntegrityVerificationResult,
} from "@/lib/actions/contract-integrity";
import { AdminUnauthorizedNoticeModal, type UnauthorizedNoticeData } from "@/components/admin/modals/AdminUnauthorizedNoticeModal";

export interface AdminContractDetailData {
  id: string;
  jobId: string;
  jobTitle: string;
  jobStatus: string | null;
  status: string | null;
  termsStatus: string | null;
  amount: number;
  workLocation: string | null;
  createdAt: string | null;
  clientSignedAt: string | null;
  workerSignedAt: string | null;
  signedAt: string | null;
  pdfUrl: string | null;
  documentHash: string | null;
  clientId: string;
  clientName: string;
  clientEmail: string | null;
  workerId: string;
  workerName: string;
  workerEmail: string | null;
  payment: {
    id: string;
    amount: number;
    commissionAmount: number;
    netAmount: number;
    status: string;
    chapaStatus: string | null;
    chapaRef: string | null;
    chapaReference: string | null;
    createdAt: string;
  } | null;
  verificationRequest: {
    id: string;
    submittedTxRef: string;
    paymentChannel: string;
    receiptFileName: string;
    status: string;
    createdAt: string;
  } | null;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminContractDetailClient({ contract }: { contract: AdminContractDetailData }) {
  const [rolePerspective, setRolePerspective] = useState<IntegrityRolePerspective>("admin");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<IntegrityVerificationResult | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [authNotice, setAuthNotice] = useState<UnauthorizedNoticeData | null>(null);

  const isExecuted = Boolean(contract.signedAt);
  const clientSigned = Boolean(contract.clientSignedAt);
  const workerSigned = Boolean(contract.workerSignedAt);
  const payment = contract.payment;
  const commissionPct =
    payment && payment.amount > 0 ? Math.round((payment.commissionAmount / payment.amount) * 100) : 0;

  const handleVerifyIntegrity = async (selectedRole: IntegrityRolePerspective = rolePerspective) => {
    setRolePerspective(selectedRole);
    setVerifying(true);
    try {
      const res = await verifyContractIntegrity({
        contractIdOrHash: contract.id,
        submittedHash: contract.documentHash || undefined,
        rolePerspective: selectedRole,
      });
      setVerifyResult(res);
    } finally {
      setVerifying(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const res = await fetch(`/api/contracts/${contract.id}/pdf`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        let errorMsg =
          "You do not have administrative clearance to export this contract PDF, or the contract is still awaiting signatures.";
        try {
          const json = await res.json();
          if (json?.message) errorMsg = json.message;
          else if (json?.error) errorMsg = json.error;
        } catch {
          // ignore parse failure
        }
        setAuthNotice({
          isOpen: true,
          title: res.status === 409 ? "Contract PDF Not Available Yet" : "Restricted Action",
          message: errorMsg,
          requiredRole: "Disputes / Governance / Super Admin",
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DireSkill-Contract-${contract.id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <AdminUnauthorizedNoticeModal
        notice={authNotice}
        onClose={() => setAuthNotice(null)}
      />

      {/* Top Navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/admin/contracts"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-foreground transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Contracts Registry</span>
          </Link>
          <Link
            href="/admin/payments"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-semibold text-muted-foreground hover:text-foreground transition"
          >
            <span>Payments Ledger</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {payment && payment.status === "released" && (
            <a
              href={`/api/payments/${payment.id}/receipt`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>View Chapa Receipt</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-accent-foreground hover:opacity-90 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{downloadingPdf ? "Exporting PDF..." : "Download Contract PDF"}</span>
          </button>
        </div>
      </div>

      {/* Header Card */}
      <Card className="border-border bg-card">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <CopyBadge value={contract.id} label={`Contract #${contract.id.slice(0, 8)}`} />
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                    isExecuted
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                  }`}
                >
                  {isExecuted ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                  <span>{isExecuted ? "Executed & Binding" : "Awaiting Execution"}</span>
                </span>
                {contract.status && (
                  <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-secondary border border-border text-muted-foreground">
                    {contract.status}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-bold text-foreground">{contract.jobTitle}</h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {contract.workLocation || "Dire Dawa"}
                </span>
                <span>Created {formatDate(contract.createdAt)}</span>
                {contract.signedAt && <span>Locked {formatDate(contract.signedAt)}</span>}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground block">
                Agreed Contract Amount
              </span>
              <p className="text-2xl font-bold font-mono text-foreground mt-0.5">
                ETB {Number(contract.amount || 0).toLocaleString()}
              </p>
              {contract.termsStatus && (
                <span className="text-[11px] text-muted-foreground capitalize">
                  Terms: {contract.termsStatus.replace("_", " ")}
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Signatures & Counterparties */}
        <Card className="border-border bg-card">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <PenTool className="w-4 h-4 text-accent" />
              <span>Bipartite Digital Signatures</span>
            </div>

            <div className="divide-y divide-border/70 text-xs">
              <div className="py-3 first:pt-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-sky-500" />
                    <span className="font-semibold text-foreground">{contract.clientName}</span>
                    <span className="text-[11px] text-muted-foreground">(Client)</span>
                  </div>
                  <Link
                    href={`/admin/clients/${contract.clientId}`}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    View Client Profile
                  </Link>
                </div>
                <div className="flex items-center justify-between pl-6">
                  <span className="text-muted-foreground">
                    {clientSigned ? `Signed ${formatDate(contract.clientSignedAt)}` : "Signature pending"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      clientSigned
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {clientSigned ? "Signed" : "Pending"}
                  </span>
                </div>
              </div>

              <div className="py-3 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-emerald-500" />
                    <span className="font-semibold text-foreground">{contract.workerName}</span>
                    <span className="text-[11px] text-muted-foreground">(Worker)</span>
                  </div>
                  <Link
                    href={`/admin/workers/${contract.workerId}`}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    View Worker Profile
                  </Link>
                </div>
                <div className="flex items-center justify-between pl-6">
                  <span className="text-muted-foreground">
                    {workerSigned ? `Signed ${formatDate(contract.workerSignedAt)}` : "Signature pending"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      workerSigned
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {workerSigned ? "Signed" : "Pending"}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Linked Payment & Chapa Receipt */}
        <Card className="border-border bg-card">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <FileCheck2 className="w-4 h-4 text-accent" />
                <span>Linked Payment &amp; Chapa Receipt</span>
              </div>
              {payment && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-border bg-secondary text-foreground">
                  {payment.status}
                </span>
              )}
            </div>

            {payment ? (
              <div className="space-y-3 text-xs">
                <div className="divide-y divide-border/60">
                  <div className="py-2 flex justify-between">
                    <span className="text-muted-foreground">Gross Payment</span>
                    <span className="font-mono font-bold text-foreground">ETB {payment.amount.toLocaleString()}</span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-muted-foreground">Platform Commission ({commissionPct}%)</span>
                    <span className="font-mono font-semibold text-accent">
                      ETB {payment.commissionAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between">
                    <span className="text-muted-foreground">Net Worker Settlement</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ETB {payment.netAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <span className="text-muted-foreground">Merchant Ref (tx_ref)</span>
                    <span className="font-mono font-semibold text-foreground break-all text-right">
                      {payment.chapaRef || "—"}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-3">
                    <span className="text-muted-foreground">Chapa Receipt Ref</span>
                    <span className="font-mono font-semibold text-foreground break-all text-right">
                      {payment.chapaReference || "—"}
                    </span>
                  </div>
                </div>

                {payment.status === "released" && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={`/api/payments/${payment.id}/receipt`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                    >
                      <span>Open Official Chapa Receipt</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={`/api/payments/${payment.id}/receipt?format=summary`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold transition"
                    >
                      <span>Receipt Summary</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No payment transaction has been recorded for this contract yet.
              </p>
            )}

            {contract.verificationRequest && (
              <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-foreground">
                    Manual Receipt ({contract.verificationRequest.paymentChannel.replace("_", " ").toUpperCase()})
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Ref: {contract.verificationRequest.submittedTxRef} • {contract.verificationRequest.status}
                  </p>
                </div>
                <a
                  href={`/api/payments/verifications/${contract.verificationRequest.id}/receipt`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                >
                  <span>View Uploaded Screenshot</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cryptographic Hash & Integrity Check */}
      <Card className="border-border bg-card">
        <CardContent className="p-6 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-muted-foreground">
              <Fingerprint className="w-4 h-4 text-accent" />
              <span>SHA-256 Contract Integrity Verification</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(["admin", "client", "worker"] as IntegrityRolePerspective[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleVerifyIntegrity(role)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize transition cursor-pointer ${
                    rolePerspective === role
                      ? "bg-accent text-accent-foreground border-accent"
                      : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {role} view
                </button>
              ))}
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerifyIntegrity(rolePerspective)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground text-background text-[11px] font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
              >
                {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>{verifying ? "Verifying..." : "Verify Integrity Hash"}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary/40 p-3 font-mono text-[11px] break-all">
            {contract.documentHash || "No SHA-256 integrity seal recorded yet."}
          </div>

          {verifyResult && (
            <div
              className={`rounded-xl border p-4 space-y-1.5 ${
                verifyResult.success && verifyResult.integrityStatus === "VERIFIED_INTACT"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {verifyResult.success && verifyResult.integrityStatus === "VERIFIED_INTACT" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {verifyResult.success
                    ? `${verifyResult.integrityStatus} (${verifyResult.roleView.viewerLabel})`
                    : verifyResult.error}
                </span>
              </div>
              {verifyResult.success && <p className="text-xs opacity-90">{verifyResult.summaryMessage}</p>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
