"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BarChart2 } from "lucide-react";
import { SidebarWaveBackdrop } from "@/components/admin/SidebarWaveBackdrop";

function useContainerWidth(defaultWidth = 760) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(defaultWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  return { ref, width: Math.max(320, width) };
}

/**
 * Generates an SVG cubic bezier smooth curve path through valid points,
 * strictly clamped within [minY, maxY] so zero segments never dip below the axis.
 */
function buildSmoothSplinePath(
  points: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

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

function getNiceCeilingWithHeadroom(maxVal: number): number {
  if (maxVal <= 0) return 100;
  const target = maxVal * 1.18;
  const exp = Math.pow(10, Math.floor(Math.log10(target)));
  const fraction = target / exp;
  const niceSteps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const niceFraction = niceSteps.find((s) => fraction <= s) ?? 10;
  return niceFraction * exp;
}

export function formatCompactTick(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return String(Math.round(value));
}

export interface UnifiedBarSplineChartProps {
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  labelKey: string;
  fullLabelKey?: string;
  barKey: string;
  barLabel: string;
  barTheme?: "admin" | "brand";
  lineKey?: string;
  lineLabel?: string;
  lineColor?: string;
  dashedLineKey?: string;
  dashedLineLabel?: string;
  sharePrimaryAxis?: boolean;
  formatBarTick?: (value: number) => string;
  formatLineTick?: (value: number) => string;
  formatBarDetail?: (value: number, row: Record<string, any>) => string;
  formatLineDetail?: (value: number, row: Record<string, any>) => string;
  formatDashedDetail?: (value: number, row: Record<string, any>) => string;
  emptyText?: string;
  headerRight?: React.ReactNode;
}

export function UnifiedBarSplineChart({
  title,
  subtitle,
  data,
  labelKey,
  fullLabelKey,
  barKey,
  barLabel,
  barTheme = "admin",
  lineKey,
  lineLabel,
  lineColor = "#45BA50",
  dashedLineKey,
  dashedLineLabel,
  sharePrimaryAxis = false,
  formatBarTick = formatCompactTick,
  formatLineTick = formatCompactTick,
  formatBarDetail = (v) => `ETB ${Math.round(v).toLocaleString()}`,
  formatLineDetail = (v) => `ETB ${Math.round(v).toLocaleString()}`,
  formatDashedDetail = (v) => `ETB ${Math.round(v).toLocaleString()}`,
  emptyText = "No chart data available yet.",
  headerRight,
}: UnifiedBarSplineChartProps) {
  const uid = useId().replace(/:/g, "");
  const gradId = `unifiedBarGrad-${uid}`;
  const gradActiveId = `unifiedBarGradActive-${uid}`;

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { ref: containerRef, width } = useContainerWidth(820);

  const accentHex =
    barTheme === "brand" ? "#45BA50" : "var(--admin-accent, #0066CC)";

  const height = 220;
  const hasRightAxis = Boolean(lineKey && !sharePrimaryAxis);
  const pad = { top: 18, right: hasRightAxis ? 42 : 18, bottom: 30, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baselineY = pad.top + plotH;

  const slotW = plotW / Math.max(data.length, 1);
  const barW = Math.min(54, Math.max(14, slotW * 0.56));

  const barValues = data.map((d) => Number(d[barKey] ?? 0));
  const lineValues = lineKey
    ? data.map((d) => (d[lineKey] === null || d[lineKey] === undefined ? null : Number(d[lineKey])))
    : [];
  const dashedValues = dashedLineKey
    ? data.map((d) =>
        d[dashedLineKey] === null || d[dashedLineKey] === undefined
          ? null
          : Number(d[dashedLineKey])
      )
    : [];

  const primaryPool = [
    ...barValues,
    ...(sharePrimaryAxis
      ? lineValues.filter((v): v is number => v !== null)
      : []),
    ...dashedValues.filter((v): v is number => v !== null),
  ];
  const maxPrimary = Math.max(...primaryPool, 0);
  const niceMaxPrimary = getNiceCeilingWithHeadroom(maxPrimary);

  const validLineNums = lineValues.filter((v): v is number => v !== null);
  const maxLine = Math.max(...validLineNums, 0);
  const niceMaxLine = sharePrimaryAxis
    ? niceMaxPrimary
    : maxLine > 0
      ? getNiceCeilingWithHeadroom(maxLine)
      : 100;

  const yTickRatios = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const yPosFromRatio = (ratio: number) =>
    baselineY - Math.max(0, Math.min(1, ratio)) * plotH;

  // Build spline points only across non-null segments
  const lineSegments: Array<Array<{ x: number; y: number; idx: number }>> = [];
  if (lineKey) {
    let current: Array<{ x: number; y: number; idx: number }> = [];
    data.forEach((d, idx) => {
      const raw = d[lineKey];
      if (raw === null || raw === undefined) {
        if (current.length > 0) {
          lineSegments.push(current);
          current = [];
        }
        return;
      }
      const val = Number(raw);
      current.push({
        idx,
        x: pad.left + idx * slotW + slotW / 2,
        y: yPosFromRatio(niceMaxLine > 0 ? val / niceMaxLine : 0),
      });
    });
    if (current.length > 0) lineSegments.push(current);
  }

  const dashedPoints: Array<{ x: number; y: number }> = [];
  if (dashedLineKey) {
    data.forEach((d, idx) => {
      const raw = d[dashedLineKey];
      if (raw !== null && raw !== undefined) {
        dashedPoints.push({
          x: pad.left + idx * slotW + slotW / 2,
          y: yPosFromRatio(niceMaxPrimary > 0 ? Number(raw) / niceMaxPrimary : 0),
        });
      }
    });
  }

  const activeIdx = hoveredIdx !== null ? hoveredIdx : selectedIdx;
  const activeRow =
    activeIdx !== null && activeIdx >= 0 && activeIdx < data.length
      ? data[activeIdx]
      : null;

  const totalBar = barValues.reduce((sum, v) => sum + v, 0);
  const totalLine = validLineNums.reduce((sum, v) => sum + v, 0);

  return (
    <section
      aria-label={title}
      className="bg-card border border-border rounded-2xl shadow-xs p-5 flex flex-col"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-semibold text-foreground truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[11.5px] text-muted-foreground truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3.5 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: accentHex }}
              aria-hidden="true"
            />
            {barLabel}
          </span>
          {lineKey && lineLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: lineColor }}
                aria-hidden="true"
              />
              {lineLabel}
            </span>
          )}
          {dashedLineKey && dashedLineLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 border-t-2 border-dashed border-muted-foreground"
                aria-hidden="true"
              />
              {dashedLineLabel}
            </span>
          )}
          {headerRight}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="relative overflow-hidden rounded-xl border border-border/70 bg-secondary/20 py-14 text-center px-4">
          <SidebarWaveBackdrop
            variant={barTheme === "brand" ? "brand" : "admin"}
            className="h-28 opacity-55 dark:opacity-30"
          />
          <p className="relative z-10 text-xs font-medium text-muted-foreground">
            {emptyText}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div ref={containerRef} className="w-full">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              width="100%"
              height={height}
              className="block overflow-visible"
              role="img"
              aria-label={title}
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentHex} stopOpacity="0.82" />
                  <stop offset="65%" stopColor={accentHex} stopOpacity="0.38" />
                  <stop offset="100%" stopColor={accentHex} stopOpacity="0.08" />
                </linearGradient>
                <linearGradient id={gradActiveId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentHex} stopOpacity="0.96" />
                  <stop offset="65%" stopColor={accentHex} stopOpacity="0.54" />
                  <stop offset="100%" stopColor={accentHex} stopOpacity="0.16" />
                </linearGradient>
              </defs>

              {/* Horizontal dashed gridlines & Y ticks */}
              {yTickRatios.map((ratio) => {
                const y = yPosFromRatio(ratio);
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
                      {formatBarTick(niceMaxPrimary * ratio)}
                    </text>
                    {hasRightAxis && maxLine > 0 && (
                      <text
                        x={width - pad.right + 8}
                        y={y + 4}
                        textAnchor="start"
                        style={{ fill: lineColor }}
                        className="text-[10.5px] tabular-nums font-medium"
                      >
                        {formatLineTick(niceMaxLine * ratio)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Vertical guide lines */}
              {data.map((_, idx) => {
                const xRight = pad.left + (idx + 1) * slotW;
                return (
                  <line
                    key={`v-${idx}`}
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

              {/* Solid left Y-axis */}
              <line
                x1={pad.left}
                y1={pad.top}
                x2={pad.left}
                y2={baselineY}
                stroke="currentColor"
                className="text-border"
                strokeWidth="1"
              />

              {/* Bars */}
              {data.map((d, idx) => {
                const cx = pad.left + idx * slotW + slotW / 2;
                const bx = cx - barW / 2;
                const val = Number(d[barKey] ?? 0);
                const ratio = niceMaxPrimary > 0 ? val / niceMaxPrimary : 0;
                const by = yPosFromRatio(ratio);
                const bh = baselineY - by;
                const isHighlighted = hoveredIdx === idx || selectedIdx === idx;

                return (
                  <g
                    key={`bar-${idx}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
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
                          fill={isHighlighted ? `url(#${gradActiveId})` : `url(#${gradId})`}
                        />
                        <rect
                          x={bx + 1}
                          y={by}
                          width={Math.max(0, barW - 2)}
                          height="2.5"
                          rx="1"
                          fill={accentHex}
                        />
                      </>
                    )}
                    <text
                      x={cx}
                      y={height - 8}
                      textAnchor="middle"
                      style={isHighlighted ? { fill: accentHex } : undefined}
                      className={`text-[11px] transition-colors ${
                        isHighlighted ? "font-semibold" : "fill-muted-foreground"
                      }`}
                    >
                      {String(d[labelKey] ?? "")}
                    </text>
                  </g>
                );
              })}

              {/* Optional dashed reference spline */}
              {dashedPoints.length > 0 && (
                <path
                  d={buildSmoothSplinePath(dashedPoints, pad.top, baselineY)}
                  fill="none"
                  stroke="currentColor"
                  className="text-muted-foreground/80 pointer-events-none"
                  strokeDasharray="4 4"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}

              {/* Primary smooth spline */}
              {lineSegments.map((seg, sIdx) => (
                <path
                  key={`seg-${sIdx}`}
                  d={buildSmoothSplinePath(seg, pad.top, baselineY)}
                  fill="none"
                  stroke={lineColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="pointer-events-none"
                />
              ))}

              {/* Spline dots */}
              {lineSegments.flat().map((pt) => {
                const isHighlighted =
                  hoveredIdx === pt.idx || selectedIdx === pt.idx;
                return (
                  <g
                    key={`pt-${pt.idx}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() =>
                      setSelectedIdx(selectedIdx === pt.idx ? null : pt.idx)
                    }
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHighlighted ? 5.5 : 4}
                      fill={lineColor}
                      stroke="var(--card, #ffffff)"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive Detail Bar / Range Totals */}
          {activeRow ? (
            <div className="px-3 py-2 rounded-xl bg-secondary/70 border border-border flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-foreground">
                {String(
                  (fullLabelKey && activeRow[fullLabelKey]) || activeRow[labelKey] || ""
                )}
              </span>
              <div className="flex flex-wrap items-center gap-3.5 text-muted-foreground tabular-nums">
                <span>
                  {barLabel}:{" "}
                  <strong className="text-foreground">
                    {formatBarDetail(Number(activeRow[barKey] ?? 0), activeRow)}
                  </strong>
                </span>
                {lineKey &&
                  lineLabel &&
                  activeRow[lineKey] !== null &&
                  activeRow[lineKey] !== undefined && (
                    <span>
                      {lineLabel}:{" "}
                      <strong style={{ color: lineColor }}>
                        {formatLineDetail(Number(activeRow[lineKey]), activeRow)}
                      </strong>
                    </span>
                  )}
                {dashedLineKey &&
                  dashedLineLabel &&
                  activeRow[dashedLineKey] !== null &&
                  activeRow[dashedLineKey] !== undefined && (
                    <span>
                      {dashedLineLabel}:{" "}
                      <strong className="text-foreground">
                        {formatDashedDetail(Number(activeRow[dashedLineKey]), activeRow)}
                      </strong>
                    </span>
                  )}
              </div>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-xl bg-secondary/40 border border-border/60 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <span>
                {barLabel}:{" "}
                <strong className="text-foreground tabular-nums">
                  {formatBarDetail(totalBar, data[0] || {})}
                </strong>
              </span>
              {lineKey && lineLabel && validLineNums.length > 0 && (
                <span>
                  {lineLabel}:{" "}
                  <strong style={{ color: lineColor }} className="tabular-nums">
                    {formatLineDetail(totalLine, data[0] || {})}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export interface GroupedSeriesItem {
  key: string;
  label: string;
  color: string;
}

export interface UnifiedGroupedBarChartProps {
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  labelKey: string;
  series: GroupedSeriesItem[];
  formatTick?: (value: number) => string;
  formatValue?: (value: number) => string;
}

export function UnifiedGroupedBarChart({
  title,
  subtitle,
  data,
  labelKey,
  series,
  formatTick = formatCompactTick,
  formatValue = (v) => `ETB ${Math.round(v).toLocaleString()}`,
}: UnifiedGroupedBarChartProps) {
  const uid = useId().replace(/:/g, "");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { ref: containerRef, width } = useContainerWidth(560);

  const height = 220;
  const pad = { top: 18, right: 16, bottom: 30, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baselineY = pad.top + plotH;

  const allVals = data.flatMap((d) => series.map((s) => Number(d[s.key] ?? 0)));
  const niceMax = getNiceCeilingWithHeadroom(Math.max(...allVals, 0));
  const yTickRatios = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const yPosFromRatio = (ratio: number) =>
    baselineY - Math.max(0, Math.min(1, ratio)) * plotH;

  const slotW = plotW / Math.max(data.length, 1);
  const groupW = Math.min(84, slotW * 0.72);
  const gap = 5;
  const singleBarW = Math.max(
    10,
    (groupW - gap * Math.max(series.length - 1, 0)) / Math.max(series.length, 1)
  );

  const activeIdx = hoveredIdx !== null ? hoveredIdx : selectedIdx;
  const activeRow =
    activeIdx !== null && activeIdx >= 0 && activeIdx < data.length
      ? data[activeIdx]
      : null;

  return (
    <section
      aria-label={title}
      className="bg-card border border-border rounded-2xl shadow-xs p-5 flex flex-col h-full justify-between"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-secondary text-muted-foreground flex items-center justify-center shrink-0">
              <BarChart2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[14.5px] font-semibold text-foreground truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11.5px] text-muted-foreground truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground">
            {series.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                {s.label}
              </span>
            ))}
          </div>
        </div>

        <div ref={containerRef} className="w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            height={height}
            className="block overflow-visible"
            role="img"
            aria-label={title}
          >
            <defs>
              {series.map((s, sIdx) => (
                <linearGradient
                  key={s.key}
                  id={`grpGrad-${uid}-${sIdx}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.88" />
                  <stop offset="70%" stopColor={s.color} stopOpacity="0.44" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.12" />
                </linearGradient>
              ))}
            </defs>

            {yTickRatios.map((ratio) => {
              const y = yPosFromRatio(ratio);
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
                    {formatTick(niceMax * ratio)}
                  </text>
                </g>
              );
            })}

            <line
              x1={pad.left}
              y1={pad.top}
              x2={pad.left}
              y2={baselineY}
              stroke="currentColor"
              className="text-border"
              strokeWidth="1"
            />

            {data.map((d, idx) => {
              const slotCenter = pad.left + idx * slotW + slotW / 2;
              const startX = slotCenter - groupW / 2;
              const isHighlighted = hoveredIdx === idx || selectedIdx === idx;

              return (
                <g
                  key={`q-${idx}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
                >
                  <rect
                    x={pad.left + idx * slotW}
                    y={pad.top}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                  />
                  {series.map((s, sIdx) => {
                    const val = Number(d[s.key] ?? 0);
                    const ratio = niceMax > 0 ? val / niceMax : 0;
                    const by = yPosFromRatio(ratio);
                    const bh = baselineY - by;
                    const bx = startX + sIdx * (singleBarW + gap);
                    return (
                      <g key={s.key}>
                        {bh > 1 && (
                          <>
                            <rect
                              x={bx}
                              y={by}
                              width={singleBarW}
                              height={Math.max(0, bh)}
                              rx="3"
                              fill={`url(#grpGrad-${uid}-${sIdx})`}
                              opacity={isHighlighted || activeIdx === null ? 1 : 0.65}
                            />
                            <rect
                              x={bx + 0.5}
                              y={by}
                              width={Math.max(0, singleBarW - 1)}
                              height="2.5"
                              rx="1"
                              fill={s.color}
                            />
                          </>
                        )}
                      </g>
                    );
                  })}
                  <text
                    x={slotCenter}
                    y={height - 8}
                    textAnchor="middle"
                    className={`text-[11px] transition-colors ${
                      isHighlighted
                        ? "fill-[var(--admin-accent,#0066CC)] font-semibold"
                        : "fill-muted-foreground"
                    }`}
                  >
                    {String(d[labelKey] ?? "")}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Interactive Quarter Summary */}
      <div className="mt-2 px-3 py-2 rounded-xl bg-secondary/60 border border-border/70 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
        {activeRow ? (
          <>
            <span className="font-semibold text-foreground">
              {String(activeRow[labelKey] ?? "")}
            </span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              {series.map((s) => (
                <span key={s.key}>
                  {s.label}:{" "}
                  <strong className="text-foreground">
                    {formatValue(Number(activeRow[s.key] ?? 0))}
                  </strong>
                </span>
              ))}
            </div>
          </>
        ) : (
          series.map((s) => (
            <span key={s.key} className="tabular-nums">
              {s.label}:{" "}
              <strong className="text-foreground">
                {formatValue(
                  data.reduce((sum, row) => sum + Number(row[s.key] ?? 0), 0)
                )}
              </strong>
            </span>
          ))
        )}
      </div>
    </section>
  );
}
