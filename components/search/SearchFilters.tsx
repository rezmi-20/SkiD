"use client";

import { ViewMode, SearchFilters as FilterType } from "./types";
import { useLanguage } from "@/context/LanguageContext";
import { DIRE_DAWA_FILTER_OPTIONS } from "@/lib/dire-dawa-districts";
import { Switch } from "@/components/base/switch/switch";
import { 
  RiEqualizerLine,
  RiStarFill,
  RiCompassLine,
  RiRestartLine,
  RiCloseLine,
  RiShieldCheckFill,
  RiFlashlightFill,
  RiDropFill,
  RiPaintBrushFill,
  RiBroadcastFill,
  RiHomeGearFill,
  RiAppsLine,
  RiMapPinLine
} from "@remixicon/react";
import { cx } from "@/utils/cx";

interface SearchFiltersProps {
  filters: FilterType;
  setFilters: (f: FilterType | ((prev: FilterType) => FilterType)) => void;
  resultsCount: number;
  onClose?: () => void;
  onApply?: () => void;
  className?: string;
}

// 5 Active Trades strictly (No coming soon trades)
const CATEGORIES = [
  { labelKey: "search.trade.all" as const, value: "", icon: RiAppsLine, color: "text-text-primary" },
  { labelKey: "search.trade.electrical" as const, value: "electrical", icon: RiFlashlightFill, color: "text-amber-500" },
  { labelKey: "search.trade.plumbing" as const, value: "plumbing", icon: RiDropFill, color: "text-blue-500" },
  { labelKey: "search.trade.painting" as const, value: "painting", icon: RiPaintBrushFill, color: "text-pink-500" },
  { labelKey: "search.trade.finishing" as const, value: "house_finishing", icon: RiHomeGearFill, color: "text-emerald-500" },
  { labelKey: "search.trade.satellite" as const, value: "satellite_dish", icon: RiBroadcastFill, color: "text-cyan-500" },
];

const KEBELES = [...DIRE_DAWA_FILTER_OPTIONS];

const RATING_PRESETS = [
  { labelKey: "search.ratingAny" as const, label: "", value: 0 },
  { labelKey: null, label: "3.5+ ★", value: 3.5 },
  { labelKey: null, label: "4.0+ ★", value: 4.0 },
  { labelKey: null, label: "4.5+ ★", value: 4.5 },
];

const SORT_OPTIONS = [
  { value: "Nearest" as const, labelKey: "search.sortNearest" as const },
  { value: "Highest Rated" as const, labelKey: "search.sortHighestRated" as const },
  { value: "Most Reviewed" as const, labelKey: "search.sortMostReviewed" as const },
];

const DISTANCE_PRESETS = [5, 10, 25, 50];

export default function SearchFilters({
  filters,
  setFilters,
  resultsCount,
  onClose,
  onApply,
  className = "",
}: SearchFiltersProps) {
  const { t } = useLanguage();

  const handleReset = () => {
    setFilters({
      query: "",
      category: "",
      neighborhood: "All Dire Dawa",
      minRating: 0,
      maxDistance: 50,
      sortBy: "Nearest",
      verifiedOnly: false,
      availableOnly: false,
    });
  };

  const activeCount = [
    Boolean(filters.category),
    Boolean(filters.neighborhood && filters.neighborhood !== "All Dire Dawa"),
    Boolean(filters.minRating > 0),
    Boolean(filters.maxDistance && filters.maxDistance < 50),
    Boolean(filters.verifiedOnly),
    Boolean(filters.availableOnly),
    Boolean(filters.query),
  ].filter(Boolean).length;

  return (
    <div className={cx("space-y-4 select-none", className)}>
      {/* ── Header Title Block ── */}
      <div className="flex items-center justify-between pb-2 border-b border-separator-border">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[#134e27] text-[#a4fe47] flex items-center justify-center shrink-0 border border-[#45BA50]/30 shadow-xs">
            <RiEqualizerLine className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-body-medium font-bold text-text-primary leading-tight">
              {t("search.refine") || "Filter Artisans"}
            </h3>
            <p className="text-caption-1-semibold text-text-tertiary">
              {t("search.matchingCriteria", { count: resultsCount })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#134e27] text-[#a4fe47] border border-[#45BA50]/30">
              {t("search.activeCount", { count: activeCount })}
            </span>
          )}
          {onClose && (
            <button
              onClick={onClose}
              aria-label={t("search.closeFilters")} className="h-11 w-11 rounded-lg bg-background-tertiary-default text-text-secondary hover:text-text-primary flex items-center justify-center transition-colors shrink-0"
              title={t("search.closeFilters")}
            >
              <RiCloseLine className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ── Kebele / Neighborhood Selector ── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-caption-1-semibold text-text-tertiary font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <RiMapPinLine className="w-3.5 h-3.5 text-[#45BA50]" /> {t("search.kebeleNeighborhood")}
          </span>
          {filters.neighborhood && filters.neighborhood !== "All Dire Dawa" && (
            <button
              onClick={() => setFilters(f => ({ ...f, neighborhood: "All Dire Dawa" }))}
              className="text-[10px] text-[#45BA50] hover:underline font-bold"
            >
              {t("search.reset")}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {KEBELES.map((nh) => {
            const isSelected = (filters.neighborhood || "All Dire Dawa") === nh;
            return (
              <button
                key={nh}
                type="button"
                onClick={() => setFilters(f => ({ ...f, neighborhood: nh }))} aria-pressed={isSelected}
                className={cx(
                  "px-3 py-1.5 min-h-11 rounded-xl text-caption-1-semibold font-bold text-center transition-all active:scale-95 border truncate",
                  isSelected
                    ? "bg-[#134e27] text-[#a4fe47] border-[#45BA50] font-black shadow-xs"
                    : "bg-background-primary-default border-border-button-default text-text-secondary hover:bg-background-tertiary-default"
                )}
              >
                {nh === "All Dire Dawa" ? t("search.allDireDawa") : nh}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 5 Active Trades Selector ── */}
      <div className="space-y-2 pt-1 border-t border-separator-border">
        <div className="flex items-center justify-between text-caption-1-semibold text-text-tertiary font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <RiAppsLine className="w-3.5 h-3.5 text-[#45BA50]" /> {t("search.activeTrade")}
          </span>
          {filters.category && (
            <button
              onClick={() => setFilters(f => ({ ...f, category: "" }))}
              className="text-[10px] text-[#45BA50] hover:underline font-bold"
            >
              {t("search.reset")}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = (!filters.category && cat.value === "") || filters.category === cat.value;
            return (
              <button
                key={cat.value || "all"}
                type="button"
                onClick={() => setFilters(f => ({ ...f, category: cat.value }))} aria-pressed={isSelected}
                className={cx(
                  "flex items-center gap-2 px-3 py-2 min-h-11 rounded-xl text-caption-1-semibold font-bold text-start transition-all active:scale-95 border",
                  isSelected
                    ? "bg-[#45BA50] text-white border-[#45BA50] shadow-sm font-black"
                    : "bg-background-primary-default border-border-button-default text-text-primary hover:bg-background-tertiary-default"
                )}
              >
                <Icon className={cx("w-4 h-4 shrink-0", isSelected ? "text-white" : cat.color)} />
                <span className="truncate">{t(cat.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Verified Pros Toggle (Using BoardUI Switch) ── */}
      <div className="flex items-center justify-between p-3 rounded-2xl border border-border-button-default bg-background-primary-default hover:border-[#45BA50]/40 transition-colors">
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          <div className={cx(
            "h-8 w-8 rounded-xl flex items-center justify-center shrink-0 transition-colors",
            filters.verifiedOnly ? "bg-[#45BA50] text-white" : "bg-background-tertiary-default text-text-tertiary"
          )}>
            <RiShieldCheckFill className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-body-medium font-bold text-text-primary leading-tight">{t("search.verifiedOnlyTitle")}</p>
            <p className="text-caption-1-semibold text-text-tertiary truncate">{t("search.kebeleFayda")}</p>
          </div>
        </div>

        <Switch
          isSelected={Boolean(filters.verifiedOnly)}
          onChange={(checked) => setFilters(f => ({ ...f, verifiedOnly: checked }))}
          aria-label={t("search.verifiedOnlyTitle")}
        />
      </div>

      {/* ── Online Now Only Toggle ── */}
      <div className="flex items-center justify-between p-3 rounded-2xl border border-border-button-default bg-background-primary-default hover:border-[#45BA50]/40 transition-colors">
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          <div className={cx(
            "h-8 w-8 rounded-xl flex items-center justify-center shrink-0 transition-colors",
            filters.availableOnly ? "bg-[#45BA50]/15 text-[#45BA50]" : "bg-background-tertiary-default text-text-tertiary"
          )}>
            <span className={cx(
              "size-2.5 rounded-full",
              filters.availableOnly ? "bg-[#45BA50]" : "bg-text-tertiary"
            )} />
          </div>
          <div className="min-w-0">
            <p className="text-body-medium font-bold text-text-primary leading-tight">{t("search.onlineOnlyTitle")}</p>
            <p className="text-caption-1-semibold text-text-tertiary truncate">{t("search.onlineOnlyDesc")}</p>
          </div>
        </div>

        <Switch
          isSelected={Boolean(filters.availableOnly)}
          onChange={(checked) => setFilters(f => ({ ...f, availableOnly: checked }))}
          aria-label={t("search.onlineOnlyTitle")}
        />
      </div>

      {/* ── Minimum Rating Filter ── */}
      <div className="space-y-2 pt-1 border-t border-separator-border">
        <div className="flex items-center justify-between text-caption-1-semibold text-text-tertiary font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <RiStarFill className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> {t("search.minRating")}
          </span>
          <span className="font-black text-amber-500 text-xs">
            {filters.minRating > 0 ? `${filters.minRating.toFixed(1)} ★` : t("search.ratingAnyShort")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {RATING_PRESETS.map((preset) => {
            const isSelected = (filters.minRating || 0) === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => setFilters(f => ({ ...f, minRating: preset.value }))} aria-pressed={isSelected}
                className={cx(
                  "px-3 py-1.5 min-h-11 rounded-lg text-caption-1-semibold font-bold transition-all active:scale-95 border text-center",
                  isSelected
                    ? "bg-amber-500 text-black border-amber-500 font-black shadow-xs"
                    : "bg-background-primary-default border-border-button-default text-text-primary hover:bg-background-tertiary-default"
                )}
              >
                {preset.labelKey ? t(preset.labelKey) : preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Distance Radius Slider ── */}
      <div className="space-y-2 pt-1 border-t border-separator-border">
        <div className="flex items-center justify-between text-caption-1-semibold text-text-tertiary font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <RiCompassLine className="w-3.5 h-3.5 text-[#45BA50]" /> {t("search.maxDistance")}
          </span>
          <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-[#134e27] text-[#a4fe47] border border-[#45BA50]/30">
            {filters.maxDistance || 50} km
          </span>
        </div>
        
        <input 
          type="range" min="1" max="50" step="1"
          value={filters.maxDistance || 50}
          onChange={(e) => setFilters(f => ({ ...f, maxDistance: parseInt(e.target.value) }))}
          className="w-full h-1.5 bg-background-tertiary-default rounded-full appearance-none cursor-pointer accent-[#45BA50] border border-border-button-default"
        />

        <div className="flex items-center justify-between gap-1 pt-0.5">
          {DISTANCE_PRESETS.map((dist) => (
            <button
              key={dist}
              type="button"
              onClick={() => setFilters(f => ({ ...f, maxDistance: dist }))}
              className={cx(
                "flex-1 py-1 min-h-11 rounded-lg text-[10px] font-bold border transition-all active:scale-95",
                filters.maxDistance === dist
                  ? "bg-[#134e27] text-[#a4fe47] border-[#45BA50]"
                  : "bg-background-primary-default border-border-button-default text-text-tertiary hover:bg-background-tertiary-default"
              )}
            >
              {dist} km
            </button>
          ))}
        </div>
      </div>

      {/* ── Sort By Selection ── */}
      <div className="space-y-2 pt-1 border-t border-separator-border">
        <p className="text-caption-1-semibold text-text-tertiary font-bold uppercase tracking-wider">{t("search.sortResults")}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {SORT_OPTIONS.map((opt) => {
            const isSelected = (filters.sortBy || "Nearest") === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFilters(f => ({ ...f, sortBy: opt.value }))} aria-pressed={isSelected}
                className={cx(
                  "py-1.5 px-2 min-h-11 rounded-lg text-[10px] font-bold border text-center transition-all active:scale-95 truncate",
                  isSelected
                    ? "bg-[#134e27] text-[#a4fe47] border-[#45BA50] font-black"
                    : "bg-background-primary-default border-border-button-default text-text-secondary hover:bg-background-tertiary-default"
                )}
              >
                {t(opt.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Footer Actions ── */}
      <div className="pt-2 border-t border-separator-border flex items-center gap-2">
        <button
          onClick={handleReset}
          className="h-11 px-3.5 rounded-xl border border-border-button-default bg-background-primary-default hover:bg-background-tertiary-default text-text-primary text-xs font-bold inline-flex items-center gap-1.5 transition-colors active:scale-95"
        >
          <RiRestartLine className="w-3.5 h-3.5" />
          <span>{t("search.reset")}</span>
        </button>

        {onApply ? (
          <button
            onClick={onApply}
            className="flex-1 h-11 px-4 rounded-xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(69,186,80,0.3)] active:scale-95 transition-all"
          >
            {t("search.applyFiltersPros", { count: resultsCount })}
          </button>
        ) : (
          <div className="flex-1 text-end text-caption-1-semibold text-text-tertiary">
            {t("search.matchingPros", { count: resultsCount })}
          </div>
        )}
      </div>
    </div>
  );
}
