"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SidebarWaveBackdrop } from "../SidebarWaveBackdrop";

interface MetricCardProps {
  title: string;
  value: string;
  change: string;
  changeType: "positive" | "negative" | "neutral";
  icon: LucideIcon;
  delay?: number;
  highlight?: boolean;
  href?: string;
  sparkline?: number[];
}

function buildSparklinePoints(values: number[], width = 88, height = 24) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  return values
    .map((v, idx) => {
      const x = (idx / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function AdminMetricCard({
  title,
  value,
  change,
  changeType,
  icon: Icon,
  delay = 0,
  highlight = false,
  href,
  sparkline,
}: MetricCardProps) {
  const polyPoints = sparkline ? buildSparklinePoints(sparkline) : null;

  const cardInner = (
    <div
      className={cn(
        "group relative bg-card border rounded-xl p-3.5 xl:p-4 2xl:p-5 overflow-hidden transition-[border-color,background-color] duration-150",
        highlight
          ? "border-accent/50 hover:border-accent"
          : "border-border hover:border-accent/40",
        href && "cursor-pointer",
      )}
      style={{ animationDelay: `${delay * 60}ms` }}
    >
      {highlight ? (
        <SidebarWaveBackdrop variant="admin" className="h-24 opacity-55 dark:opacity-30" />
      ) : (
        <SidebarWaveBackdrop
          variant={delay % 2 === 1 ? "brand" : "admin"}
          className="h-20 opacity-40 dark:opacity-22"
        />
      )}
      <div className="relative z-10 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
            {title}
          </span>
          <div className="flex items-center gap-1.5">
            {href && (
              <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
            )}
            <div
              className={cn(
                "w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-150",
                highlight
                  ? "bg-accent/15 text-accent"
                  : "bg-secondary text-muted-foreground group-hover:bg-accent/10 group-hover:text-accent",
              )}
            >
              <Icon className="w-4 h-4" />
            </div>
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <span className="block text-2xl lg:text-[26px] font-bold text-foreground tracking-tight tabular-nums truncate">
              {value}
            </span>
            <div
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                changeType === "positive" && "bg-success/10 text-success",
                changeType === "negative" && "bg-destructive/10 text-destructive",
                changeType === "neutral" && "bg-secondary text-muted-foreground",
              )}
            >
              {changeType === "positive" && <TrendingUp className="w-3 h-3" />}
              {changeType === "negative" && <TrendingDown className="w-3 h-3" />}
              <span className="truncate">{change}</span>
            </div>
          </div>

          {polyPoints && (
            <svg
              width="88"
              height="24"
              viewBox="0 0 88 24"
              fill="none"
              aria-hidden="true"
              className={cn(
                "shrink-0 opacity-80",
                changeType === "negative" ? "text-destructive" : "text-accent",
              )}
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyPoints}
              />
            </svg>
          )}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl">
        {cardInner}
      </Link>
    );
  }

  return cardInner;
}
