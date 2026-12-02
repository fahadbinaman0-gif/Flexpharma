"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBDT } from "@/lib/money";
import type { SalesChartPoint } from "@/lib/dashboard";

/** Net sales by day — an area chart, the reference dashboard's
 * "Sales Overview". Zero-filled by fillSalesByDay, so days without
 * sales show as 0 instead of a gap. */
export function SalesChart({
  data,
  netLabel,
}: {
  data: SalesChartPoint[];
  netLabel: string;
}) {
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#157a52" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#157a52" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12 }}
            minTickGap={28}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12 }}
            width={64}
            tickFormatter={(value: number) =>
              value >= 1000 ? `৳${(value / 1000).toFixed(0)}k` : `৳${value}`
            }
          />
          <Tooltip
            formatter={(value) => [formatBDT(Number(value)), netLabel]}
          />
          <Area
            type="monotone"
            dataKey="net"
            stroke="#157a52"
            strokeWidth={2}
            fill="url(#salesFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
