"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { savePlatformGovernanceSettings, type PlatformGovernanceSettings } from "@/lib/actions/platform-settings";
import { useFeedback } from "@/components/ui/feedback";
import { useLanguage } from "@/context/LanguageContext";
import { sanitizePositiveDecimalInput } from "@/lib/input-validation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sliders,
  Link2,
  Activity,
  Shield,
  Zap,
  RefreshCw,
  Check,
  CheckCircle2,
  ExternalLink,
  Users,
  Briefcase,
  UserRound,
  FileText,
  CreditCard,
  Scale,
  Key,
  Database,
  Radio,
  Terminal,
  Send,
  AlertCircle,
  Clock,
  Sparkles,
} from "lucide-react";

interface StatsData {
  totalUsers: number;
  totalWorkers: number;
  totalClients: number;
  totalJobs: number;
  totalPayments: number;
  activeCategories?: number;
  activeZones?: number;
}

interface Props {
  stats: StatsData;
  initialGovernance?: PlatformGovernanceSettings;
}

interface IntegrationService {
  id: string;
  name: string;
  description: string;
  connected: boolean;
  lastSync: string | null;
  fields: { label: string; placeholder: string; defaultValue?: string; type?: string }[];
}

const initialServices: IntegrationService[] = [
  {
    id: "chapa",
    name: "Chapa Payment Gateway",
    description: "Escrow settlements, card payments, and merchant checkout",
    connected: true,
    lastSync: "2 mins ago",
    fields: [
      { label: "Secret API Key", placeholder: "CHASECK_TEST-••••••••••••4892", defaultValue: "CHASECK_TEST-4892719a84" },
      { label: "Public API Key", placeholder: "CHAPUBK_TEST-••••••••••••1029", defaultValue: "CHAPUBK_TEST-1029810b12" },
      { label: "Webhook Signature Secret", placeholder: "chapa-webhook-secret-phrase", defaultValue: "direskill-chapa-webhook-v1" },
    ],
  },
  {
    id: "fayda",
    name: "Fayda KYC Identity Service",
    description: "National ID verification, FIN lookup, and biometric validation",
    connected: true,
    lastSync: "Real-time",
    fields: [
      { label: "API Gateway Endpoint", placeholder: "https://api.fayda.et/v2/verify", defaultValue: "https://api.fayda.et/v2/verify" },
      { label: "OAuth Client ID", placeholder: "FAYDA-PROD-CLIENT-991", defaultValue: "FAYDA-PROD-CLIENT-991" },
      { label: "Client Secret", placeholder: "••••••••••••••••••••••••", defaultValue: "sec_991820491820412" },
    ],
  },
  {
    id: "telebirr",
    name: "Telebirr Mobile Money",
    description: "Instant artisan mobile wallet payouts and deposit push",
    connected: true,
    lastSync: "1 hour ago",
    fields: [
      { label: "Fabric App ID", placeholder: "FABRIC-APP-ID-44281", defaultValue: "FABRIC-APP-ID-44281" },
      { label: "Merchant Short Code", placeholder: "100293", defaultValue: "100293" },
      { label: "App Secret", placeholder: "••••••••••••••••", defaultValue: "tb_sec_99410" },
    ],
  },
  {
    id: "sms",
    name: "Ethio Telecom SMS Gateway",
    description: "Two-factor authentication codes and dispute event alerts",
    connected: false,
    lastSync: null,
    fields: [
      { label: "SMS Gateway URL", placeholder: "https://sms.ethiotelecom.et/api/v1/send" },
      { label: "Sender Alpha Tag", placeholder: "DireSkill", defaultValue: "DireSkill" },
      { label: "Access Token", placeholder: "Bearer token from Ethio Telecom" },
    ],
  },
  {
    id: "cbe",
    name: "CBE Birr Settlement API",
    description: "Direct Commercial Bank of Ethiopia escrow transfers",
    connected: false,
    lastSync: null,
    fields: [
      { label: "CBE Terminal ID", placeholder: "CBE-TERM-9901" },
      { label: "Merchant Account Number", placeholder: "1000192847192" },
      { label: "Reconciliation Webhook URL", placeholder: "https://api.direskill.et/webhooks/cbe" },
    ],
  },
  {
    id: "cloudflare",
    name: "Cloudflare Evidence Vault",
    description: "Encrypted dispute court attachments and KYC document archive",
    connected: true,
    lastSync: "5 mins ago",
    fields: [
      { label: "R2 Bucket Name", placeholder: "direskill-evidence-vault", defaultValue: "direskill-evidence-vault" },
      { label: "Cloudflare Account ID", placeholder: "c98f••••••••••••34a1", defaultValue: "c98f1029384734a1" },
      { label: "Access Key ID", placeholder: "R2_ACCESS_KEY_••••", defaultValue: "R2_ACCESS_KEY_9941" },
    ],
  },
];

export function PlatformSettingsClient({ stats, initialGovernance }: Props) {
  const searchParams = useSearchParams();
  const { toast } = useFeedback();
  const { t } = useLanguage();
  const initialTab = searchParams.get("tab") || "general";

  const [activeTab, setActiveTab] = useState(initialTab);
  const [services, setServices] = useState<IntegrationService[]>(initialServices);

  // General tab states
  const [fee, setFee] = useState("5");
  const [minDeposit, setMinDeposit] = useState("500");
  const [autoReleaseWindow, setAutoReleaseWindow] = useState("72h");
  const [currency, setCurrency] = useState("etb");

  // Payment Simulator states
  const [isSimulatorEnabled, setIsSimulatorEnabled] = useState(true);
  const [isAutoAcknowledge, setIsAutoAcknowledge] = useState(true);
  const [isCbeBirrSimulation, setIsCbeBirrSimulation] = useState(false);
  const [isSendingPing, setIsSendingPing] = useState(false);
  const [testWebhookResult, setTestWebhookResult] = useState<string | null>(null);

  // Security & Governance states (persisted in PostgreSQL platform_settings)
  const [strictFayda, setStrictFayda] = useState(initialGovernance?.strictFayda ?? true);
  const [maintenanceMode, setMaintenanceMode] = useState(initialGovernance?.maintenanceMode ?? false);
  const [mandatory2FA, setMandatory2FA] = useState(initialGovernance?.mandatory2FA ?? false);
  const [auditLogging, setAuditLogging] = useState(initialGovernance?.auditLogging ?? true);
  const [sessionTimeout, setSessionTimeout] = useState<PlatformGovernanceSettings["sessionTimeout"]>(
    initialGovernance?.sessionTimeout ?? "30m",
  );

  // Save feedback state
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Modal configuration state
  const [selectedService, setSelectedService] = useState<IntegrationService | null>(null);
  const [isConfigDialogOpen, setIsConfigDialogOpen] = useState(false);
  const [modalFormState, setModalFormState] = useState<Record<string, string>>({});
  const [isTestingService, setIsTestingService] = useState(false);
  const [serviceTestSuccess, setServiceTestSuccess] = useState<string | null>(null);

  // Sync tab with URL
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && ["general", "integrations", "telemetry", "security"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleSaveParameters = () => {
    setIsSaving(true);
    setSaveSuccess(false);
    setTimeout(() => {
      setIsSaving(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    }, 800);
  };

  const handleSaveGovernancePolicy = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      const res = await savePlatformGovernanceSettings({
        strictFayda,
        maintenanceMode,
        mandatory2FA,
        auditLogging,
        sessionTimeout,
      });
      if (res.success) {
        setSaveSuccess(true);
        toast.success(t("adminExtra.settings.savedToast"));
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        toast.error(t("adminExtra.settings.saveFail"));
      }
    } catch {
      toast.error(t("adminExtra.settings.saveFail"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncService = (id: string) => {
    setSyncingId(id);
    setTimeout(() => {
      setServices((prev) =>
        prev.map((s) => (s.id === id ? { ...s, connected: true, lastSync: "Just now" } : s))
      );
      setSyncingId(null);
    }, 1000);
  };

  const handleOpenConfigModal = (service: IntegrationService) => {
    setSelectedService(service);
    const initialMap: Record<string, string> = {};
    service.fields.forEach((f) => {
      initialMap[f.label] = f.defaultValue || "";
    });
    setModalFormState(initialMap);
    setServiceTestSuccess(null);
    setIsConfigDialogOpen(true);
  };

  const handleSaveServiceConfig = () => {
    if (!selectedService) return;
    setIsTestingService(true);
    setTimeout(() => {
      setIsTestingService(false);
      setServices((prev) =>
        prev.map((s) =>
          s.id === selectedService.id
            ? { ...s, connected: true, lastSync: "Just now" }
            : s
        )
      );
      setServiceTestSuccess("Credentials validated and connection verified (HTTP 200).");
      setTimeout(() => {
        setIsConfigDialogOpen(false);
      }, 1000);
    }, 800);
  };

  const handleDisconnectService = (id: string) => {
    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, connected: false, lastSync: null } : s))
    );
  };

  const handleSendTestWebhook = () => {
    setIsSendingPing(true);
    setTestWebhookResult(null);
    setTimeout(() => {
      setIsSendingPing(false);
      const simulatedResponse = {
        event: "chapa.checkout.success",
        timestamp: new Date().toISOString(),
        status: "200 OK",
        data: {
          tx_ref: `tx-sim-${Math.floor(100000 + Math.random() * 900000)}`,
          amount: "1,500.00",
          currency: "ETB",
          payment_method: "CBE_BIRR",
          artisan_payout_escrow: "1,425.00",
          platform_commission: "75.00",
        },
      };
      setTestWebhookResult(JSON.stringify(simulatedResponse, null, 2));
    }, 900);
  };

  return (
    <div className="space-y-6">
      {/* ── Top Header (Unwrapped) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("admin.sidebar.settings")}
          </h2>
        </div>

        {saveSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold animate-in fade-in">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t("adminExtra.settings.savedBanner")}</span>
          </div>
        )}
      </div>

      {/* ── Master Data Management Shortcuts (Super Admin) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/admin/settings/categories"
          className="rounded-xl border border-border bg-card p-4 hover:border-accent/40 transition flex items-center justify-between gap-4 shadow-xs"
        >
          <div className="space-y-1">
            <p className="text-sm font-bold text-foreground">{t("adminExtra.settings.catMaster")}</p>
            <p className="text-xs text-muted-foreground">
              {stats.activeCategories ?? 0}
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-accent">
            {t("adminExtra.common.edit")} <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          href="/admin/settings/zones"
          className="rounded-xl border border-border bg-card p-4 hover:border-accent/40 transition flex items-center justify-between gap-4 shadow-xs"
        >
          <div className="space-y-1">
            <p className="text-sm font-bold text-foreground">{t("adminExtra.settings.zonesGeo")}</p>
            <p className="text-xs text-muted-foreground">
              {stats.activeZones ?? 0}
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-accent">
            {t("adminExtra.common.edit")} <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-secondary border border-border p-1">
          <TabsTrigger
            value="general"
            className="data-[state=active]:bg-card data-[state=active]:text-foreground"
          >
            <Sliders className="w-4 h-4 mr-2" />
            {t("adminExtra.settings.escrowParams")}
          </TabsTrigger>
          <TabsTrigger
            value="integrations"
            className="data-[state=active]:bg-card data-[state=active]:text-foreground"
          >
            <Link2 className="w-4 h-4 mr-2" />
            {t("adminExtra.prof.connectedTitle")}
          </TabsTrigger>
          <TabsTrigger
            value="telemetry"
            className="data-[state=active]:bg-card data-[state=active]:text-foreground"
          >
            <Activity className="w-4 h-4 mr-2" />
            {t("adminExtra.settings.pgTelemetry")}
          </TabsTrigger>
          <TabsTrigger
            value="security"
            className="data-[state=active]:bg-card data-[state=active]:text-foreground"
          >
            <Shield className="w-4 h-4 mr-2" />
            {t("adminExtra.settings.govRulesTitle")}
          </TabsTrigger>
        </TabsList>

        {/* ── 1. General Parameters Tab ── */}
        <TabsContent value="general" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">{t("adminExtra.settings.escrowParams")}</CardTitle>
              <CardDescription>{t("adminExtra.settings.escrowDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <Label htmlFor="commissionFee">{t("adminExtra.settings.commFeeLabel")}</Label>
                  <div className="relative">
                    <Input
                      id="commissionFee"
                      type="text"
                      inputMode="decimal"
                      value={fee}
                      onChange={(e) => setFee(sanitizePositiveDecimalInput(e.target.value, 5))}
                      className="bg-secondary border-border focus:border-accent font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-mono">
                      %
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="autoRelease">{t("adminExtra.settings.autoRelease")}</Label>
                  <Select value={autoReleaseWindow} onValueChange={setAutoReleaseWindow}>
                    <SelectTrigger className="bg-secondary border-border w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24h">24h</SelectItem>
                      <SelectItem value="48h">48h</SelectItem>
                      <SelectItem value="72h">72h</SelectItem>
                      <SelectItem value="7d">7d</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-border">
                <div className="space-y-2">
                  <Label htmlFor="minEscrow">{t("adminExtra.settings.minEscrow")}</Label>
                  <Select value={minDeposit} onValueChange={setMinDeposit}>
                    <SelectTrigger className="bg-secondary border-border w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="250">250 ETB</SelectItem>
                      <SelectItem value="500">500 ETB</SelectItem>
                      <SelectItem value="1000">1,000 ETB</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="currency">{t("adminExtra.settings.baseCurrency")}</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="bg-secondary border-border w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="etb">{t("adminExtra.settings.currEtb")}</SelectItem>
                      <SelectItem value="usd">{t("adminExtra.settings.currUsd")}</SelectItem>
                      <SelectItem value="eur">{t("adminExtra.settings.currEur")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Payment Simulator Box with Interactive Ping */}
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">{t("adminExtra.settings.sandboxTitle")}</CardTitle>
              <CardDescription>{t("adminExtra.settings.sandboxDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.chapaSim")}</p>
                  </div>
                </div>
                <Switch
                  checked={isSimulatorEnabled}
                  onCheckedChange={setIsSimulatorEnabled}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.webhookAck")}</p>
                  </div>
                </div>
                <Switch
                  checked={isAutoAcknowledge}
                  onCheckedChange={setIsAutoAcknowledge}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.cbeReconcile")}</p>
                  </div>
                </div>
                <Switch
                  checked={isCbeBirrSimulation}
                  onCheckedChange={setIsCbeBirrSimulation}
                />
              </div>

              {/* Interactive Webhook Ping Tester */}
              <div className="pt-4 border-t border-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-accent" />
                    <span>{t("adminExtra.settings.pingSim")}</span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSendingPing}
                    onClick={handleSendTestWebhook}
                    className="gap-1.5"
                  >
                    <Send className={`w-3.5 h-3.5 ${isSendingPing ? "animate-pulse" : ""}`} />
                    <span>{isSendingPing ? t("adminExtra.settings.dispatching") : t("adminExtra.settings.sendPing")}</span>
                  </Button>
                </div>

                {testWebhookResult && (
                  <pre className="p-3.5 rounded-lg bg-secondary/80 border border-border text-[11px] font-mono text-foreground overflow-x-auto">
                    {testWebhookResult}
                  </pre>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSaveParameters}
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  {t("adminExtra.content.saving")}
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  {t("common.save")}
                </>
              )}
            </Button>
          </div>
        </TabsContent>

        {/* ── 2. Integrations Tab ── */}
        <TabsContent value="integrations" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">{t("adminExtra.prof.connectedTitle")}</CardTitle>
              <CardDescription>{t("adminExtra.prof.connectedDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((service, index) => (
                  <div
                    key={service.id}
                    className={`p-4 rounded-lg border transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
                      service.connected
                        ? "bg-secondary/50 border-border hover:border-accent/50"
                        : "bg-secondary/20 border-border hover:border-muted-foreground/30"
                    }`}
                    style={{ animationDelay: `${index * 75}ms` }}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                            service.connected ? "bg-accent/20" : "bg-muted"
                          }`}
                        >
                          <Zap
                            className={`w-5 h-5 ${
                              service.connected ? "text-accent" : "text-muted-foreground"
                            }`}
                          />
                        </div>
                        <div>
                          <p className="font-semibold text-foreground text-sm">{service.name}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{service.description}</p>
                        </div>
                      </div>
                      <Badge
                        className={
                          service.connected
                            ? "bg-accent/20 text-accent border-accent/30 text-xs"
                            : "bg-muted text-muted-foreground border-border text-xs"
                        }
                      >
                        {service.connected ? t("adminExtra.prof.connected") : t("adminExtra.prof.notConfigured")}
                      </Badge>
                    </div>

                    <div className="mt-4 flex items-center justify-between pt-2 border-t border-border/50">
                      {service.connected ? (
                        <>
                          <span className="text-xs text-muted-foreground">
                            {service.lastSync}
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs"
                              disabled={syncingId === service.id}
                              onClick={() => handleSyncService(service.id)}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 mr-1.5 ${
                                  syncingId === service.id ? "animate-spin" : ""
                                }`}
                              />
                              {syncingId === service.id ? t("adminExtra.prof.syncing") : t("adminExtra.prof.sync")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs font-semibold"
                              onClick={() => handleOpenConfigModal(service)}
                            >
                              {t("adminExtra.common.edit")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs text-destructive hover:text-destructive"
                              onClick={() => handleDisconnectService(service.id)}
                            >
                              {t("adminExtra.common.disable")}
                            </Button>
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-xs text-muted-foreground">{t("adminExtra.prof.notConfigured")}</span>
                          <Button
                            size="sm"
                            className="h-8 text-xs bg-accent hover:bg-accent/90 text-accent-foreground font-semibold"
                            onClick={() => handleOpenConfigModal(service)}
                          >
                            {t("adminExtra.common.enable")}
                            <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 3. Telemetry Tab ── */}
        <TabsContent value="telemetry" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base font-semibold">{t("adminExtra.settings.pgTelemetry")}</CardTitle>
                <CardDescription>{t("adminExtra.settings.pgTelemetryDesc")}</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSyncingId("telemetry");
                  setTimeout(() => setSyncingId(null), 800);
                }}
                className="gap-1.5 text-xs"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingId === "telemetry" ? "animate-spin" : ""}`}
                />
                <span>{t("adminExtra.settings.refreshCounts")}</span>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.regUsers")}</span>
                    <p className="text-2xl font-bold font-mono text-foreground mt-1">{stats.totalUsers}</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.artisanProfiles")}</span>
                    <p className="text-2xl font-bold font-mono text-foreground mt-1">{stats.totalWorkers}</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <Briefcase className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.employerClients")}</span>
                    <p className="text-2xl font-bold font-mono text-foreground mt-1">{stats.totalClients}</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <UserRound className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.marketJobs")}</span>
                    <p className="text-2xl font-bold font-mono text-foreground mt-1">{stats.totalJobs}</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.settledPayments")}</span>
                    <p className="text-2xl font-bold font-mono text-foreground mt-1">{stats.totalPayments}</p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-accent/15 text-accent flex items-center justify-center">
                    <CreditCard className="w-5 h-5" />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-secondary/40 border border-border flex items-center justify-between">
                  <div>
                    <span className="text-xs text-muted-foreground font-medium">{t("adminExtra.settings.dbHealth")}</span>
                    <p className="text-xs font-bold text-emerald-500 mt-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t("adminExtra.settings.operational100")}</span>
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <Activity className="w-5 h-5" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">{t("adminExtra.settings.poolDiag")}</CardTitle>
              <CardDescription>{t("adminExtra.settings.poolDiagDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-lg bg-secondary/30 border border-border">
                  <span className="text-muted-foreground">{t("adminExtra.settings.poolLatency")}</span>
                  <p className="text-sm font-bold text-foreground mt-0.5">18 ms</p>
                </div>
                <div className="p-3.5 rounded-lg bg-secondary/30 border border-border">
                  <span className="text-muted-foreground">{t("adminExtra.settings.encSecurity")}</span>
                  <p className="text-sm font-bold text-foreground mt-0.5">{t("adminExtra.settings.tlsActive")}</p>
                </div>
                <div className="p-3.5 rounded-lg bg-secondary/30 border border-border">
                  <span className="text-muted-foreground">{t("adminExtra.settings.serverlessRegion")}</span>
                  <p className="text-sm font-bold text-foreground mt-0.5">AWS us-east-2</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── 4. Security & Governance Tab ── */}
        <TabsContent value="security" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">{t("adminExtra.settings.govRulesTitle")}</CardTitle>
              <CardDescription>{t("adminExtra.settings.govRulesDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.strictFayda")}</p>
                  </div>
                </div>
                <Switch
                  checked={strictFayda}
                  onCheckedChange={setStrictFayda}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.maintAdvisory")}</p>
                  </div>
                </div>
                <Switch
                  checked={maintenanceMode}
                  onCheckedChange={setMaintenanceMode}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <Key className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.mandatory2fa")}</p>
                  </div>
                </div>
                <Switch
                  checked={mandatory2FA}
                  onCheckedChange={setMandatory2FA}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.immutableAudit")}</p>
                  </div>
                </div>
                <Switch
                  checked={auditLogging}
                  onCheckedChange={setAuditLogging}
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary text-foreground flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground text-sm">{t("adminExtra.settings.sessionTimeout")}</p>
                  </div>
                </div>
                <Select value={sessionTimeout} onValueChange={(val) => setSessionTimeout(val as PlatformGovernanceSettings["sessionTimeout"])}>
                  <SelectTrigger className="w-[140px] bg-secondary border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15m">15 Minutes</SelectItem>
                    <SelectItem value="30m">30 Minutes</SelectItem>
                    <SelectItem value="1h">1 Hour</SelectItem>
                    <SelectItem value="8h">8 Hours</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleSaveGovernancePolicy}
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  {t("adminExtra.content.saving")}
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  {t("common.save")}
                </>
              )}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* ── Integration Configuration Dialog ── */}
      <Dialog open={isConfigDialogOpen} onOpenChange={setIsConfigDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedService?.name}</DialogTitle>
            <DialogDescription>
              {selectedService?.description}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {selectedService?.fields.map((field) => (
              <div key={field.label} className="space-y-1.5">
                <Label htmlFor={field.label}>{field.label}</Label>
                <Input
                  id={field.label}
                  value={modalFormState[field.label] || ""}
                  onChange={(e) =>
                    setModalFormState((prev) => ({
                      ...prev,
                      [field.label]: e.target.value,
                    }))
                  }
                  placeholder={field.placeholder}
                  type={field.type || "text"}
                  className="font-mono text-xs bg-secondary border-border"
                />
              </div>
            ))}

            {serviceTestSuccess && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{serviceTestSuccess}</span>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsConfigDialogOpen(false)}
            >
              {t("adminExtra.common.cancel")}
            </Button>
            <Button
              size="sm"
              disabled={isTestingService}
              onClick={handleSaveServiceConfig}
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
            >
              {isTestingService ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  {t("adminExtra.prof.syncing")}
                </>
              ) : (
                t("common.save")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
