"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export interface MonthlyVolumePoint {
  month: string;
  escrow: number;
  commission: number;
  txCount?: number;
}

const defaultData: MonthlyVolumePoint[] = [
  { month: "Jun", escrow: 0, commission: 0, txCount: 0 },
  { month: "Jul", escrow: 0, commission: 0, txCount: 0 },
  { month: "Aug", escrow: 1000, commission: 50, txCount: 1 },
  { month: "Sep", escrow: 0, commission: 0, txCount: 0 },
  { month: "Oct", escrow: 1000, commission: 50, txCount: 1 },
  { month: "Nov", escrow: 0, commission: 0, txCount: 0 },
];

/**
 * Generates an SVG cubic bezier smooth curve path through data points,
 * strictly clamped within [minY, maxY] so zero segments never dip below the axis.
 */
function buildSmoothSplinePath(
  points: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const isFlatAtBound =
      (p1.y >= maxY - 0.5 && p2.y >= maxY - 0.5) ||
      (p1.y <= minY + 0.5 && p2.y <= minY + 0.5);

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = isFlatAtBound ? p1.y : clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = isFlatAtBound ? p2.y : clampY(p2.y - (p3.y - p1.y) / 6);

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
}

function formatAxisTick(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return String(Math.round(value));
}

function getNiceCeilingWithHeadroom(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const target = maxVal * 1.18;
  const exp = Math.pow(10, Math.floor(Math.log10(target)));
  const fraction = target / exp;
  const niceSteps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const niceFraction = niceSteps.find((s) => fraction <= s) ?? 10;
  return niceFraction * exp;
}

interface EscrowVolumeChartProps {
  data?: MonthlyVolumePoint[];
}

export function EscrowVolumeChart({ data }: EscrowVolumeChartProps) {
  const { t } = useLanguage();
  const [range, setRange] = useState<"6M" | "12M">("6M");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(720);
  const [viewportHeight, setViewportHeight] = useState(900);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setContainerWidth(next);
      setViewportHeight(window.innerHeight || 900);
    };
    updateSize();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      window.addEventListener("resize", updateSize);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", updateSize);
      };
    }
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const sourceData = data && data.length > 0 ? data : defaultData;
  const displayData = useMemo(() => {
    if (range === "6M") return sourceData.slice(-6);
    return sourceData.slice(-12);
  }, [sourceData, range]);

  const width = Math.max(320, containerWidth);
  const height = viewportHeight <= 760 ? 172 : viewportHeight <= 860 ? 192 : 216;
  const pad = { top: 18, right: 42, bottom: 28, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baselineY = pad.top + plotH;

  const slotW = plotW / Math.max(displayData.length, 1);
  const barW = Math.min(54, Math.max(16, slotW * 0.56));

  const maxEscrow = Math.max(...displayData.map((d) => Number(d.escrow || 0)), 0);
  const maxCommission = Math.max(...displayData.map((d) => Number(d.commission || 0)), 0);
  const niceMaxEscrow = getNiceCeilingWithHeadroom(maxEscrow);
  const niceMaxCommission = maxCommission > 0 ? getNiceCeilingWithHeadroom(maxCommission) : 100;

  const yTickRatios = [0, 0.2, 0.4, 0.6, 0.8, 1];

  const yPosFromRatio = (ratio: number) =>
    baselineY - Math.max(0, Math.min(1, ratio)) * plotH;

  const linePoints = displayData.map((d, idx) => ({
    x: pad.left + idx * slotW + slotW / 2,
    y: yPosFromRatio(maxCommission > 0 ? Number(d.commission || 0) / niceMaxCommission : 0),
  }));

  const splinePath = buildSmoothSplinePath(linePoints, pad.top, baselineY);
  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : displayData.findIndex((d) => d.month === selectedMonth);
  const activePoint = activeIdx >= 0 ? displayData[activeIdx] : null;

  const totalEscrowRange = displayData.reduce((acc, p) => acc + Number(p.escrow || 0), 0);
  const totalCommissionRange = displayData.reduce((acc, p) => acc + Number(p.commission || 0), 0);

  return (
    <section
      aria-label={t("adminExtra.dash.escrowTitle")}
      className="h-full bg-card border border-border rounded-2xl shadow-xs p-5 flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-semibold text-foreground truncate">
              {t("adminExtra.dash.escrowTitle")}
            </h3>
            <p className="text-[11.5px] text-muted-foreground truncate">
              {t("adminExtra.dash.escrowSub")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 shrink-0">
          <div className="flex items-center gap-3 text-[12px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[var(--admin-accent,#0066CC)]"
                aria-hidden="true"
              />
              {t("adminExtra.dash.escrowVolume")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#45BA50]"
                aria-hidden="true"
              />
              {t("adminExtra.dash.commission")}
            </span>
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border/80">
            {(["6M", "12M"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setRange(opt);
                  setHoveredIdx(null);
                }}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  range === opt
                    ? "bg-card text-[var(--admin-accent,#0066CC)] shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt === "6M" ? t("adminExtra.dash.range6m") : t("adminExtra.dash.range12m")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Full-Width Compact Responsive SVG Plot */}
      <div className="relative flex-1 flex flex-col justify-between gap-2">
        <div ref={containerRef} className="w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            height={height}
            className="block overflow-visible"
            role="img"
            aria-label={t("adminExtra.dash.escrowTitle")}
          >
            <defs>
              <linearGradient id="direEscrowBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.82" />
                <stop offset="65%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.38" />
                <stop offset="100%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.08" />
              </linearGradient>
              <linearGradient id="direEscrowBarGradActive" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.96" />
                <stop offset="65%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.54" />
                <stop offset="100%" stopColor="var(--admin-accent, #0066CC)" stopOpacity="0.16" />
              </linearGradient>
            </defs>

            {/* Horizontal dashed gridlines + Left (Escrow) & Right (Commission) Y ticks */}
            {yTickRatios.map((ratio) => {
              const y = yPosFromRatio(ratio);
              const escrowTick = niceMaxEscrow * ratio;
              const commissionTick = niceMaxCommission * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="currentColor"
                    className={ratio === 0 ? "text-border" : "text-border/70"}
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-muted-foreground text-[10.5px] tabular-nums"
                  >
                    {formatAxisTick(escrowTick)}
                  </text>
                  {maxCommission > 0 && (
                    <text
                      x={width - pad.right + 8}
                      y={y + 4}
                      textAnchor="start"
                      className="fill-[#45BA50] text-[10.5px] tabular-nums font-medium"
                    >
                      {formatAxisTick(commissionTick)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Vertical subtle guide lines at month boundaries */}
            {displayData.map((d, idx) => {
              const xRight = pad.left + (idx + 1) * slotW;
              return (
                <line
                  key={`v-${d.month}-${idx}`}
                  x1={xRight}
                  y1={pad.top}
                  x2={xRight}
                  y2={baselineY}
                  stroke="currentColor"
                  className="text-border/45"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {/* Left Y-axis line */}
            <line
              x1={pad.left}
              y1={pad.top}
              x2={pad.left}
              y2={baselineY}
              stroke="currentColor"
              className="text-border"
              strokeWidth="1"
            />

            {/* Bars with crisp accent top cap */}
            {displayData.map((d, idx) => {
              const cx = pad.left + idx * slotW + slotW / 2;
              const bx = cx - barW / 2;
              const ratio = maxEscrow > 0 ? Number(d.escrow || 0) / niceMaxEscrow : 0;
              const by = yPosFromRatio(ratio);
              const bh = baselineY - by;
              const isHighlighted = hoveredIdx === idx || selectedMonth === d.month;

              return (
                <g
                  key={`${d.month}-${idx}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() =>
                    setSelectedMonth(selectedMonth === d.month ? null : d.month)
                  }
                >
                  <rect
                    x={pad.left + idx * slotW}
                    y={pad.top}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                  />
                  {bh > 1 && (
                    <>
                      <rect
                        x={bx}
                        y={by}
                        width={barW}
                        height={Math.max(0, bh)}
                        rx="3"
                        fill={
                          isHighlighted
                            ? "url(#direEscrowBarGradActive)"
                            : "url(#direEscrowBarGrad)"
                        }
                        className="transition-opacity duration-150"
                      />
                      <rect
                        x={bx + 1}
                        y={by}
                        width={Math.max(0, barW - 2)}
                        height="2.5"
                        rx="1"
                        fill="var(--admin-accent, #0066CC)"
                      />
                    </>
                  )}
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className={`text-[11px] transition-colors ${
                      isHighlighted
                        ? "fill-[var(--admin-accent,#0066CC)] font-semibold"
                        : "fill-muted-foreground"
                    }`}
                  >
                    {d.month}
                  </text>
                </g>
              );
            })}

            {/* Smooth DireSkill green spline line for commission */}
            <path
              d={splinePath}
              fill="none"
              stroke="#45BA50"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="pointer-events-none"
            />

            {/* Data point circles */}
            {linePoints.map((pt, idx) => {
              const d = displayData[idx];
              const isHighlighted = hoveredIdx === idx || selectedMonth === d.month;
              return (
                <g
                  key={`pt-${d.month}-${idx}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() =>
                    setSelectedMonth(selectedMonth === d.month ? null : d.month)
                  }
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHighlighted ? 5.5 : 4}
                    fill="#45BA50"
                    stroke="var(--card, #ffffff)"
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive detail bar on hover/click, or clean range totals */}
        {activePoint ? (
          <div className="px-3 py-2 rounded-xl bg-secondary/70 border border-border flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <span>{activePoint.month}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-[var(--admin-accent,#0066CC)] tabular-nums">
                ETB {Number(activePoint.escrow || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3.5 text-muted-foreground tabular-nums">
              <span>
                {t("adminExtra.dash.escrowShort")}:{" "}
                <strong className="text-foreground">
                  ETB {Number(activePoint.escrow || 0).toLocaleString()}
                </strong>
              </span>
              <span>
                {t("adminExtra.dash.commission")}:{" "}
                <strong className="text-[#45BA50]">
                  ETB {Number(activePoint.commission || 0).toLocaleString()}
                </strong>
              </span>
              {typeof activePoint.txCount === "number" && (
                <span>
                  <strong className="text-foreground">{activePoint.txCount}</strong>{" "}
                  {t("adminExtra.dash.txShort")}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="px-3 py-2 rounded-xl bg-secondary/40 border border-border/60 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
            <span>
              {t("adminExtra.dash.escrowVolume")}:{" "}
              <strong className="text-foreground tabular-nums">
                ETB {totalEscrowRange.toLocaleString()}
              </strong>
            </span>
            <span>
              {t("adminExtra.dash.commission")}:{" "}
              <strong className="text-[#45BA50] tabular-nums">
                ETB {totalCommissionRange.toLocaleString()}
              </strong>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
