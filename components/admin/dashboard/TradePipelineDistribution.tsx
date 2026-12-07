"use client";

import { useEffect, useState } from "react";
import { BarChart2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export interface TradeStageItem {
  name: string;
  value: number;
  count: number;
  color: string;
}

const defaultStages: TradeStageItem[] = [
  { name: "Satellite Dish Installer", value: 34, count: 1, color: "bg-chart-1" },
  { name: "House Finishing", value: 33, count: 1, color: "bg-chart-2" },
  { name: "Painter", value: 33, count: 1, color: "bg-chart-3" },
];

function getAdaptiveAxis(items: TradeStageItem[]): {
  axisMax: number;
  ticks: number[];
} {
  const maxVal = Math.max(...items.map((item) => Number(item.value || 0)), 0);
  if (maxVal <= 40) {
    return { axisMax: 50, ticks: [0, 10, 20, 30, 40, 50] };
  }
  if (maxVal <= 75) {
    return { axisMax: 80, ticks: [0, 20, 40, 60, 80] };
  }
  return { axisMax: 100, ticks: [0, 20, 40, 60, 80, 100] };
}

interface TradePipelineDistributionProps {
  stages?: TradeStageItem[];
  totalActiveVolume?: string;
  selectedTrade?: string;
  onSelectTrade?: (tradeName: string) => void;
}

export function TradePipelineDistribution({
  stages,
  totalActiveVolume = "ETB 2,500",
  selectedTrade = "All",
  onSelectTrade,
}: TradePipelineDistributionProps) {
  const { t } = useLanguage();
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredTrade, setHoveredTrade] = useState<string | null>(null);
  const items = stages && stages.length > 0 ? stages : defaultStages;

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 120);
    return () => clearTimeout(timer);
  }, []);

  const { axisMax, ticks } = getAdaptiveAxis(items);
  const activeKey =
    hoveredTrade ?? (selectedTrade !== "All" ? selectedTrade : null);
  const activeMetric = items.find(
    (item) => activeKey !== null && item.name.toLowerCase() === activeKey.toLowerCase()
  );
  const isSparse = items.length <= 4;

  return (
    <section
      aria-label={t("adminExtra.dash.tradesTitle")}
      className="h-full bg-card border border-border rounded-2xl shadow-xs p-5 flex flex-col justify-between animate-in fade-in slide-in-from-bottom-4 duration-500 delay-100"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-semibold text-foreground truncate">
              {t("adminExtra.dash.tradesTitle")}
            </h3>
            <p className="text-[11.5px] text-muted-foreground truncate">
              {onSelectTrade
                ? t("adminExtra.dash.tradesClickSub")
                : t("adminExtra.dash.tradesRegSub")}
            </p>
          </div>
        </div>

        {onSelectTrade && selectedTrade !== "All" && (
          <button
            type="button"
            onClick={() => onSelectTrade("All")}
            className="text-[11.5px] font-semibold text-[var(--admin-accent,#0066CC)] hover:underline shrink-0 cursor-pointer"
          >
            {t("adminExtra.dash.clearFilter")}
          </button>
        )}
      </div>

      {/* Horizontal Bars Plot Area */}
      <div className="flex-1 flex flex-col justify-center py-2">
        {/* Top Percentage Axis — ticks share exact 1px border-l offset with dashed gridlines */}
        <div className="grid grid-cols-[118px_1fr_40px] sm:grid-cols-[148px_1fr_42px] xl:grid-cols-[172px_1fr_44px] items-end mb-2">
          <div />
          <div className="relative h-4 border-l border-transparent">
            {ticks.map((tick) => {
              const pct = (tick / axisMax) * 100;
              return (
                <span
                  key={tick}
                  style={{ left: `${pct}%` }}
                  className="absolute top-0 -translate-x-1/2 text-[10.5px] text-muted-foreground tabular-nums whitespace-nowrap"
                >
                  {tick === 0 ? "0" : `${tick}%`}
                </span>
              );
            })}
          </div>
          <div />
        </div>

        {/* Bars & Vertical Dashed Gridlines */}
        <div className="relative">
          <div className="grid grid-cols-[118px_1fr_40px] sm:grid-cols-[148px_1fr_42px] xl:grid-cols-[172px_1fr_44px] absolute inset-0 pointer-events-none">
            <div />
            <div className="relative border-l border-border">
              {ticks.slice(1).map((tick) => {
                const pct = (tick / axisMax) * 100;
                return (
                  <div
                    key={tick}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 border-l border-dashed border-border/75"
                  />
                );
              })}
            </div>
            <div />
          </div>

          <div className={`relative ${isSparse ? "space-y-4 py-3" : "space-y-3 py-1.5"}`}>
            {items.map((stage, index) => {
              const isSelected =
                selectedTrade !== "All" &&
                stage.name.toLowerCase() === selectedTrade.toLowerCase();
              const isHovered = hoveredTrade === stage.name;
              const scaledWidth = isLoaded
                ? Math.max(4, Math.min(100, (Number(stage.value || 0) / axisMax) * 100))
                : 0;

              return (
                <button
                  key={stage.name}
                  type="button"
                  title={`${stage.name} — ${stage.value}% (${stage.count})`}
                  onMouseEnter={() => setHoveredTrade(stage.name)}
                  onMouseLeave={() => setHoveredTrade(null)}
                  onClick={() => onSelectTrade?.(isSelected ? "All" : stage.name)}
                  aria-pressed={isSelected}
                  className={`w-full grid grid-cols-[118px_1fr_40px] sm:grid-cols-[148px_1fr_42px] xl:grid-cols-[172px_1fr_44px] items-center group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent,#0066CC)]/35 rounded-lg ${
                    onSelectTrade ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  <div className="pr-3 text-right min-w-0">
                    <span
                      className={`block text-[12px] leading-tight transition-colors break-words ${
                        isSelected || isHovered
                          ? "text-[var(--admin-accent,#0066CC)] font-semibold"
                          : "text-foreground/90 font-medium"
                      }`}
                    >
                      {stage.name}
                    </span>
                    <span className="block text-[10px] text-muted-foreground tabular-nums mt-0.5">
                      {stage.count === 1
                        ? t("adminExtra.dash.proSingle", { count: stage.count })
                        : t("adminExtra.dash.prosCount", { count: stage.count })}
                    </span>
                  </div>

                  <div
                    className={`relative flex items-center ${
                      isSparse ? "h-8" : "h-6"
                    }`}
                  >
                    <div
                      style={{
                        width: `${scaledWidth}%`,
                        transitionDelay: `${index * 60}ms`,
                      }}
                      className={`h-full rounded-r-lg transition-all duration-500 ease-out ${
                        isSelected
                          ? "bg-gradient-to-r from-[#45BA50] to-[#22C55E] shadow-[0_3px_10px_rgba(69,186,80,0.28)]"
                          : isHovered
                            ? "bg-gradient-to-r from-[var(--admin-accent,#0066CC)] to-[#60A5FA]"
                            : "bg-gradient-to-r from-[var(--admin-accent,#0066CC)]/65 to-[#93C5FD]/90 dark:from-[var(--admin-accent,#4D9CFF)]/60 dark:to-[#60A5FA]/85"
                      }`}
                    />
                  </div>

                  <span className="ps-2.5 text-[11.5px] font-semibold tabular-nums text-foreground/85 text-right">
                    {stage.value}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contextual Metric & Total Pipeline Value Footer */}
      <div className="mt-4 pt-3 border-t border-border space-y-2">
        <div className="flex items-center justify-between text-[12px] text-muted-foreground min-h-[20px]">
          {activeMetric ? (
            <>
              <span className="font-semibold text-foreground truncate pr-2">
                {activeMetric.name} ·{" "}
                <span className="tabular-nums text-[var(--admin-accent,#0066CC)]">
                  {activeMetric.value}%
                </span>{" "}
                {t("adminExtra.dash.shareLabel")}
              </span>
              <span className="tabular-nums shrink-0 font-medium text-foreground">
                {activeMetric.count === 1
                  ? t("adminExtra.dash.proSingle", { count: activeMetric.count })
                  : t("adminExtra.dash.prosCount", { count: activeMetric.count })}
              </span>
            </>
          ) : (
            <span className="text-[11.5px] text-muted-foreground">
              {t("adminExtra.dash.tradesClickSub")}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] text-muted-foreground">
            {t("adminExtra.dash.activeContractsVal")}
          </span>
          <span className="text-lg font-bold text-foreground tabular-nums">
            {totalActiveVolume}
          </span>
        </div>
      </div>
    </section>
  );
}
