"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Palette validated with the dataviz validator (light surface): blue #2563EB and
 * teal #0D9488 pass lightness, chroma, CVD (ΔE 20.7) and contrast checks. Status
 * colours (green/amber/red) are reserved for state and never used as series colours.
 */
export const SERIES = { primary: "#2563EB", secondary: "#0D9488" } as const;
const AXIS = { fontSize: 12, fill: "#64748B" };
const GRID = "#E2E8F0";

export interface BarDatum {
  label: string;
  value: number;
}

const tooltipStyle = { borderRadius: 6, border: "1px solid #E2E8F0", fontSize: 12 };

export function SimpleBarChart({
  data,
  valueLabel,
  decimals = 0,
  height = 240,
}: {
  data: BarDatum[];
  valueLabel: string;
  decimals?: number;
  height?: number;
}) {
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} allowDecimals={decimals > 0} />
          <YAxis type="category" dataKey="label" width={150} tick={AXIS} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: "#F1F5F9" }} contentStyle={tooltipStyle} formatter={(v) => [Number(v).toFixed(decimals), valueLabel]} />
          <Bar dataKey="value" name={valueLabel} fill={SERIES.primary} radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WeeklyChart({
  data,
  receivedLabel,
  decidedLabel,
}: {
  data: { week: string; received: number; completed: number }[];
  receivedLabel: string;
  decidedLabel: string;
}) {
  return (
    <div style={{ height: 260 }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: -16 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="week" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(w: string) => w.slice(5)} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip cursor={{ fill: "#F1F5F9" }} contentStyle={tooltipStyle} />
          <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="received" name={receivedLabel} fill={SERIES.primary} radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar dataKey="completed" name={decidedLabel} fill={SERIES.secondary} radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
