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
    const timer = setTimeout(() => setIsLoaded(true), 200);
    return () => clearTimeout(timer);
  }, []);

  const ticks = [0, 20, 40, 60, 80, 100];
  const activeKey =
    hoveredTrade ?? (selectedTrade !== "All" ? selectedTrade : null);
  const activeMetric = items.find(
    (item) => activeKey !== null && item.name.toLowerCase() === activeKey.toLowerCase()
  );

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
      <div className="flex-1 flex flex-col justify-center">
        {/* Top Percentage Axis */}
        <div className="grid grid-cols-[106px_1fr_36px] items-end mb-2">
          <div />
          <div className="flex items-center justify-between text-[10.5px] text-muted-foreground tabular-nums">
            {ticks.map((tick) => (
              <span key={tick}>{tick === 0 ? "0" : `${tick}%`}</span>
            ))}
          </div>
          <div />
        </div>

        {/* Bars & Vertical Dashed Gridlines */}
        <div className="relative">
          <div className="grid grid-cols-[106px_1fr_36px] absolute inset-0 pointer-events-none">
            <div />
            <div className="relative border-l border-border">
              {ticks.slice(1).map((tick) => (
                <div
                  key={tick}
                  style={{ left: `${tick}%` }}
                  className="absolute top-0 bottom-0 border-l border-dashed border-border/70"
                />
              ))}
            </div>
            <div />
          </div>

          <div className="relative space-y-3 py-1.5">
            {items.map((stage, index) => {
              const isSelected =
                selectedTrade !== "All" &&
                stage.name.toLowerCase() === selectedTrade.toLowerCase();
              const isHovered = hoveredTrade === stage.name;
              const widthPercent = isLoaded ? Math.max(4, Math.min(100, stage.value)) : 0;

              return (
                <button
                  key={stage.name}
                  type="button"
                  title={`${stage.name} — ${stage.value}% (${stage.count})`}
                  onMouseEnter={() => setHoveredTrade(stage.name)}
                  onMouseLeave={() => setHoveredTrade(null)}
                  onClick={() => onSelectTrade?.(isSelected ? "All" : stage.name)}
                  aria-pressed={isSelected}
                  className={`w-full grid grid-cols-[106px_1fr_36px] items-center group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-accent,#0066CC)]/35 rounded-lg ${
                    onSelectTrade ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span
                    className={`text-[12px] pr-3 text-right truncate transition-colors ${
                      isSelected || isHovered
                        ? "text-[var(--admin-accent,#0066CC)] font-semibold"
                        : "text-foreground/80 font-medium"
                    }`}
                  >
                    {stage.name}
                  </span>

                  <div className="relative h-6 flex items-center">
                    <div
                      style={{
                        width: `${widthPercent}%`,
                        transitionDelay: `${index * 60}ms`,
                      }}
                      className={`h-[21px] rounded-r-lg transition-all duration-500 ease-out ${
                        isSelected
                          ? "bg-gradient-to-r from-[#45BA50] to-[#22C55E] shadow-[0_3px_10px_rgba(69,186,80,0.28)]"
                          : isHovered
                            ? "bg-gradient-to-r from-[var(--admin-accent,#0066CC)] to-[#60A5FA]"
                            : "bg-gradient-to-r from-[var(--admin-accent,#0066CC)]/60 to-[#93C5FD]/85 dark:from-[var(--admin-accent,#4D9CFF)]/55 dark:to-[#60A5FA]/80"
                      }`}
                    />
                  </div>

                  <span className="ps-2 text-[11px] font-semibold tabular-nums text-muted-foreground text-right">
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
        {activeMetric && (
          <div className="flex items-center justify-between text-[12px] text-muted-foreground">
            <span className="font-semibold text-foreground truncate pr-2">
              {activeMetric.name} ·{" "}
              <span className="tabular-nums text-[var(--admin-accent,#0066CC)]">
                {activeMetric.value}%
              </span>{" "}
              {t("adminExtra.dash.shareLabel")}
            </span>
            <span className="tabular-nums shrink-0">
              {activeMetric.count === 1
                ? t("adminExtra.dash.proSingle", { count: activeMetric.count })
                : t("adminExtra.dash.prosCount", { count: activeMetric.count })}
            </span>
          </div>
        )}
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
