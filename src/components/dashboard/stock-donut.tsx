"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { StockSummary } from "@/lib/server/reports";

/**
 * Stock donut — batches by bucket. The buckets are mutually
 * exclusive (see migration 0021), so the segments always add up to
 * the total. Colours match the reference: green in stock, amber
 * low, red out of stock, purple expired.
 */
const SEGMENTS = [
  { key: "in_stock", color: "#2c8765" },
  { key: "low_stock", color: "#d97706" },
  { key: "out_of_stock", color: "#dc2626" },
  { key: "expired", color: "#7c3aed" },
] as const;

export function StockDonut({
  summary,
  labels,
  totalLabel,
}: {
  summary: StockSummary;
  labels: Record<"in_stock" | "low_stock" | "out_of_stock" | "expired", string>;
  totalLabel: string;
}) {
  const data = SEGMENTS.map((segment) => ({
    name: labels[segment.key],
    value: summary[segment.key],
    color: segment.color,
  }));
  const total = summary.total_batches;
  return (
    <div>
      <div className="relative h-[190px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip />
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={82}
              paddingAngle={2}
              strokeWidth={0}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold">{total}</span>
          <span className="text-xs text-muted-foreground">{totalLabel}</span>
        </div>
      </div>
      <ul className="mt-2 space-y-1.5 text-sm">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            <span className="flex-1 text-muted-foreground">{entry.name}</span>
            <span className="font-medium">{entry.value}</span>
            <span className="w-10 text-right text-muted-foreground">
              {total === 0 ? "—" : `${Math.round((entry.value / total) * 100)}%`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
