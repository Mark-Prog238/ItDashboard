"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTranslations } from "@/lib/i18n/client";

/**
 * Thin, themed Recharts wrappers. Colours come from CSS variables so light/dark
 * mode and Butan Plin branding apply automatically.
 *
 * Notice `initialDimension={{ width: 520, height: 240 }}` and non-zero axis
 * domain clamping (`[0, (max) => Math.max(max, 1)]`) so Recharts always renders
 * a valid `svg.recharts-surface` with positive bounding box and zero NaN paths,
 * even during SSR or when initial counts are 0.
 */

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

type Datum = Record<string, string | number | null | undefined>;

const axisTick = { fill: "var(--muted-foreground)", fontSize: 12 };

const tooltipStyle: React.CSSProperties = {
  backgroundColor: "var(--popover)",
  color: "var(--popover-foreground)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  boxShadow: "0 4px 16px rgb(0 0 0 / 0.08)",
};

const tooltipItemStyle: React.CSSProperties = {
  color: "var(--popover-foreground)",
};

const tooltipLabelStyle: React.CSSProperties = {
  color: "var(--popover-foreground)",
  fontWeight: 600,
};

const safeNumericDomain: [number, (dataMax: number) => number] = [
  0,
  (dataMax: number) => (Number.isFinite(dataMax) && dataMax > 0 ? dataMax : 1),
];

export function ChartEmpty({
  height = 240,
  message,
}: {
  height?: number;
  message?: string;
}) {
  const t = useTranslations();
  return (
    <div
      style={{ height }}
      className="flex items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground"
    >
      {message ?? t("common.noDataYet")}
    </div>
  );
}

function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-sm"
            style={{ background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

interface CartesianProps {
  data: Datum[];
  categoryKey: string;
  series: ChartSeries[];
  height?: number;
  stacked?: boolean;
  emptyMessage?: string;
  /** render bars horizontally (good for long category labels) */
  layout?: "horizontal" | "vertical";
}

export function ChartBar({
  data,
  categoryKey,
  series,
  height = 240,
  stacked = false,
  emptyMessage,
  layout = "horizontal",
}: CartesianProps) {
  if (!data.length) {
    return <ChartEmpty height={height} message={emptyMessage} />;
  }
  const normalizedData = data.map((row) => {
    const copy: Record<string, string | number> = {
      [categoryKey]: String(row[categoryKey] ?? "—"),
    };
    for (const s of series) {
      const n = Number(row[s.key]);
      copy[s.key] = Number.isFinite(n) && n >= 0 ? n : 0;
    }
    return copy;
  });
  const vertical = layout === "vertical";
  return (
    <div className="min-w-0">
      <div style={{ height }} className="w-full min-w-0">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 520, height }}
        >
          <BarChart
            data={normalizedData}
            layout={vertical ? "vertical" : "horizontal"}
            margin={{ top: 4, right: 8, bottom: 0, left: vertical ? 8 : 0 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              vertical={vertical}
              horizontal={!vertical}
            />
            {vertical ? (
              <>
                <XAxis
                  type="number"
                  domain={safeNumericDomain}
                  tick={axisTick}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey={categoryKey}
                  tick={axisTick}
                  axisLine={false}
                  tickLine={false}
                  width={110}
                />
              </>
            ) : (
              <>
                <XAxis
                  dataKey={categoryKey}
                  tick={axisTick}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={safeNumericDomain}
                  tick={axisTick}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={44}
                />
              </>
            )}
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              contentStyle={tooltipStyle}
              itemStyle={tooltipItemStyle}
              labelStyle={tooltipLabelStyle}
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={s.color ?? CHART_COLORS[i % CHART_COLORS.length]}
                stackId={stacked ? "stack" : undefined}
                radius={stacked ? 0 : 4}
                maxBarSize={40}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 ? (
        <ChartLegend
          items={series.map((s, i) => ({
            label: s.label,
            color: s.color ?? CHART_COLORS[i % CHART_COLORS.length],
          }))}
        />
      ) : null}
    </div>
  );
}

export function ChartArea({
  data,
  categoryKey,
  series,
  height = 240,
  stacked = false,
  emptyMessage,
}: Omit<CartesianProps, "layout">) {
  if (!data.length) {
    return <ChartEmpty height={height} message={emptyMessage} />;
  }
  const normalizedData = data.map((row) => {
    const copy: Record<string, string | number> = {
      [categoryKey]: String(row[categoryKey] ?? "—"),
    };
    for (const s of series) {
      const n = Number(row[s.key]);
      copy[s.key] = Number.isFinite(n) && n >= 0 ? n : 0;
    }
    return copy;
  });
  return (
    <div className="min-w-0">
      <div style={{ height }} className="w-full min-w-0">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 520, height }}
        >
          <AreaChart
            data={normalizedData}
            margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey={categoryKey}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              minTickGap={16}
            />
            <YAxis
              domain={safeNumericDomain}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              width={44}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              itemStyle={tooltipItemStyle}
              labelStyle={tooltipLabelStyle}
            />
            {series.map((s, i) => {
              const color = s.color ?? CHART_COLORS[i % CHART_COLORS.length];
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={color}
                  fill={color}
                  fillOpacity={0.15}
                  strokeWidth={2}
                  stackId={stacked ? "stack" : undefined}
                  isAnimationActive={false}
                />
              );
            })}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {series.length > 1 ? (
        <ChartLegend
          items={series.map((s, i) => ({
            label: s.label,
            color: s.color ?? CHART_COLORS[i % CHART_COLORS.length],
          }))}
        />
      ) : null}
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color?: string;
}

export function ChartDonut({
  data,
  height = 240,
  emptyMessage,
  centerLabel,
}: {
  data: DonutSlice[];
  height?: number;
  emptyMessage?: string;
  /** caption under the total in the centre, e.g. "devices" */
  centerLabel?: string;
}) {
  const clean = data.filter((d) => Number.isFinite(d.value) && d.value > 0);
  const total = clean.reduce((sum, d) => sum + d.value, 0);
  if (!clean.length || total === 0) {
    return <ChartEmpty height={height} message={emptyMessage} />;
  }
  const colored = clean.map((d, i) => ({
    ...d,
    color: d.color ?? CHART_COLORS[i % CHART_COLORS.length],
  }));
  return (
    <div className="min-w-0">
      <div style={{ height }} className="relative w-full min-w-0">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 320, height }}
        >
          <PieChart>
            <Tooltip
              contentStyle={tooltipStyle}
              itemStyle={tooltipItemStyle}
              labelStyle={tooltipLabelStyle}
              wrapperStyle={{ zIndex: 20 }}
            />
            <Pie
              data={colored}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {colored.map((d) => (
                <Cell key={d.label} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          {centerLabel ? (
            <span className="text-xs text-muted-foreground">{centerLabel}</span>
          ) : null}
        </div>
      </div>
      <ChartLegend
        items={colored.map((d) => ({
          label: `${d.label} (${d.value})`,
          color: d.color,
        }))}
      />
    </div>
  );
}
