"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBDT } from "@/lib/money";
import type { RevenueDayPoint } from "@/lib/dashboard";

/**
 * Revenue for the last 7 Dhaka days — one bar per day, zero-filled
 * by revenueLast7Days so a day with no sales shows a 0 bar instead
 * of a gap. Single series on purpose: the figure is net revenue
 * (completed sales minus returns, the same definition as the
 * "Sales today" card), not cash collected, so a cash/baki split
 * would not add up to the bar. Today's bar is the darker brand
 * blue; the other days use the sales chart's blue.
 */
export function Revenue7DaysChart({
  data,
  netLabel,
}: {
  data: RevenueDayPoint[];
  netLabel: string;
}) {
  return (
    <div className="h-[240px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12 }}
            interval={0}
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
            cursor={{ fill: "rgba(15, 118, 172, 0.08)" }}
            labelFormatter={(_label, payload) =>
              payload?.[0]?.payload?.fullLabel ?? _label
            }
            formatter={(value) => [formatBDT(Number(value)), netLabel]}
          />
          <Bar dataKey="net" radius={[6, 6, 0, 0]} maxBarSize={56}>
            {data.map((point) => (
              <Cell
                key={point.date}
                fill={point.isToday ? "#0d628f" : "#0f76ac"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
