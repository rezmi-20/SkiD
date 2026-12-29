"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Edit3, MapPin, Plus, Power, Trash2 } from "lucide-react";
import FadeContent from "@/components/ui/fade-content";
import { useFeedback } from "@/components/ui/feedback";
import { sanitizeDecimalInput, sanitizeDigitsOnly, sanitizePositiveDecimalInput } from "@/lib/input-validation";
import {
  deleteZone,
  toggleZoneActive,
  upsertZone,
  type ZoneRow,
} from "@/lib/actions/master-data";
import { useLanguage } from "@/context/LanguageContext";

export function ZonesManagerClient({ initialZones }: { initialZones: ZoneRow[] }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { confirmDialog, toast } = useFeedback();
  const [zones, setZones] = useState<ZoneRow[]>(initialZones);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameEn, setNameEn] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [nameOm, setNameOm] = useState("");
  const [slug, setSlug] = useState("");
  const [centerLat, setCenterLat] = useState("");
  const [centerLng, setCenterLng] = useState("");
  const [radiusKm, setRadiusKm] = useState("3.0");
  const [sortOrder, setSortOrder] = useState(0);
  const [isPending, startTransition] = useTransition();

  const resetForm = () => {
    setEditingId(null);
    setNameEn("");
    setNameAm("");
    setNameOm("");
    setSlug("");
    setCenterLat("");
    setCenterLng("");
    setRadiusKm("3.0");
    setSortOrder(zones.length + 1);
  };

  const startEdit = (zone: ZoneRow) => {
    setEditingId(zone.id);
    setNameEn(zone.nameEn);
    setNameAm(zone.nameAm || "");
    setNameOm(zone.nameOm || "");
    setSlug(zone.slug);
    setCenterLat(zone.centerLat !== null ? String(zone.centerLat) : "");
    setCenterLng(zone.centerLng !== null ? String(zone.centerLng) : "");
    setRadiusKm(String(zone.radiusKm || 3.0));
    setSortOrder(zone.sortOrder);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertZone({
        id: editingId,
        slug: slug || undefined,
        nameEn,
        nameAm,
        nameOm,
        city: "Dire Dawa",
        centerLat: centerLat || null,
        centerLng: centerLng || null,
        radiusKm,
        sortOrder,
      });
      if (!res.success) {
        toast.error(res.error || t("adminExtra.zoneMgr.saveErr"));
        return;
      }
      toast.success(editingId ? t("adminExtra.zoneMgr.updatedToast") : t("adminExtra.zoneMgr.addedToast"));
      resetForm();
      router.refresh();
    });
  };

  const handleToggle = (zone: ZoneRow) => {
    startTransition(async () => {
      const res = await toggleZoneActive(zone.id, !zone.isActive);
      if (!res.success) {
        toast.error(res.error || t("adminExtra.zoneMgr.statusErr"));
        return;
      }
      setZones((prev) =>
        prev.map((z) => (z.id === zone.id ? { ...z, isActive: !zone.isActive } : z)),
      );
      toast.success(zone.isActive ? t("adminExtra.catMgr.disabledToast", { name: zone.nameEn }) : t("adminExtra.catMgr.enabledToast", { name: zone.nameEn }));
      router.refresh();
    });
  };

  const handleDelete = async (zone: ZoneRow) => {
    const ok = await confirmDialog({
      title: t("adminExtra.catMgr.deleteTitle", { name: zone.nameEn }),
      description:
        zone.linkedWorkerCount > 0 || zone.linkedJobCount > 0
          ? t("adminExtra.zoneMgr.deleteLinkedDesc", { workers: zone.linkedWorkerCount, jobs: zone.linkedJobCount })
          : t("adminExtra.zoneMgr.deleteUnusedDesc"),
      confirmLabel: t("adminExtra.common.delete"),
      variant: "danger",
    });
    if (!ok) return;

    startTransition(async () => {
      const res = await deleteZone(zone.id);
      if (!res.success) {
        toast.error(res.error || t("adminExtra.zoneMgr.deleteLinkedErr"));
        return;
      }
      setZones((prev) => prev.filter((z) => z.id !== zone.id));
      toast.success(t("adminExtra.catMgr.deletedToast", { name: zone.nameEn }));
      router.refresh();
    });
  };

  return (
    <FadeContent blur duration={0.25} className="space-y-6 pb-20 w-full">
      <div className="space-y-2">
        <Link
          href="/admin/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t("adminExtra.catMgr.backSettings")}</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              {t("adminExtra.zoneMgr.title")}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("adminExtra.zoneMgr.desc")}
            </p>
          </div>
          <Link
            href="/admin/settings/categories"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary/80 transition self-start"
          >
            <span>{t("adminExtra.zoneMgr.manageCats")}</span>
          </Link>
        </div>
      </div>

      {/* Add / Edit Form */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <MapPin className="w-4 h-4 text-accent" />
            <span>{editingId ? t("adminExtra.zoneMgr.editHeading") : t("adminExtra.zoneMgr.addHeading")}</span>
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              {t("adminExtra.catMgr.cancelEdit")}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.zoneMgr.zoneNameEn")}</label>
            <input
              type="text"
              required
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Kezira"
              className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.catMgr.amharicLabel")}</label>
            <input
              type="text"
              value={nameAm}
              onChange={(e) => setNameAm(e.target.value)}
              placeholder="e.g. ቀዚራ"
              className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.catMgr.oromoLabel")}</label>
            <input
              type="text"
              value={nameOm}
              onChange={(e) => setNameOm(e.target.value)}
              placeholder="e.g. Keziraa"
              className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.zoneMgr.centerLat")}</label>
            <input
              type="text"
              inputMode="decimal"
              value={centerLat}
              onChange={(e) => setCenterLat(sanitizeDecimalInput(e.target.value, 12))}
              placeholder="9.5931"
              className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.zoneMgr.centerLng")}</label>
            <input
              type="text"
              inputMode="decimal"
              value={centerLng}
              onChange={(e) => setCenterLng(sanitizeDecimalInput(e.target.value, 12))}
              placeholder="41.8596"
              className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">{t("adminExtra.zoneMgr.radiusSort")}</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={radiusKm}
                onChange={(e) => setRadiusKm(sanitizePositiveDecimalInput(e.target.value, 6))}
                className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground"
              />
              <input
                type="text"
                inputMode="numeric"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(sanitizeDigitsOnly(e.target.value, 4) || 0))}
                className="w-full h-9 px-3 rounded-lg bg-secondary border border-border text-xs font-mono text-foreground"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 text-xs font-bold transition disabled:opacity-40"
        >
          {editingId ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{editingId ? t("adminExtra.zoneMgr.updateBtn") : t("adminExtra.zoneMgr.createBtn")}</span>
        </button>
      </form>

      {/* Zones Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-secondary/50 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">{t("adminExtra.zoneMgr.col.zone")}</th>
                <th className="py-3 px-4">{t("adminExtra.zoneMgr.col.centroid")}</th>
                <th className="py-3 px-4">{t("adminExtra.catMgr.col.usage")}</th>
                <th className="py-3 px-4">{t("adminExtra.catMgr.col.status")}</th>
                <th className="py-3 px-4 text-right">{t("adminExtra.catMgr.col.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {zones.map((zone) => {
                const isLinked = zone.linkedWorkerCount > 0 || zone.linkedJobCount > 0;
                return (
                  <tr key={zone.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="py-3 px-4 space-y-0.5">
                      <p className="font-bold text-foreground">{zone.nameEn}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {[zone.nameAm, zone.nameOm].filter(Boolean).join(" · ") || zone.slug}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-muted-foreground">
                      {zone.centerLat !== null && zone.centerLng !== null
                        ? `${zone.centerLat.toFixed(4)}, ${zone.centerLng.toFixed(4)} (${zone.radiusKm} km)`
                        : t("adminExtra.zoneMgr.defaultRadius", { km: zone.radiusKm })}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-foreground">
                        {t("adminExtra.catMgr.usageText", { workers: zone.linkedWorkerCount, jobs: zone.linkedJobCount })}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          zone.isActive
                            ? "bg-success/10 text-success border-success/20"
                            : "bg-secondary text-muted-foreground border-border"
                        }`}
                      >
                        {zone.isActive ? t("adminExtra.common.active") : t("adminExtra.common.disabled")}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(zone)}
                          className="p-1.5 rounded-lg border border-border hover:bg-secondary text-muted-foreground hover:text-foreground"
                          title={t("adminExtra.common.edit")}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggle(zone)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border hover:bg-secondary text-foreground font-semibold"
                          title={zone.isActive ? t("adminExtra.catMgr.softDisable") : t("adminExtra.common.enable")}
                        >
                          <Power className="w-3 h-3" />
                          <span>{zone.isActive ? t("adminExtra.common.disable") : t("adminExtra.common.enable")}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(zone)}
                          className={`p-1.5 rounded-lg border transition ${
                            isLinked
                              ? "border-border text-muted-foreground/50 hover:text-destructive"
                              : "border-destructive/30 text-destructive hover:bg-destructive/10"
                          }`}
                          title={isLinked ? t("adminExtra.zoneMgr.cannotDelete") : t("adminExtra.common.delete")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </FadeContent>
  );
}
