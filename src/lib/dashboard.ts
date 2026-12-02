/**
 * Pure dashboard helpers — no database, no React. The dashboard page
 * uses them to turn raw report rows into chart data and trend badges.
 */

/** Month-over-month (or day-over-day) change in percent, or null when
 * there is no previous value to compare against — a new pharmacy
 * going from ৳0 to its first sale is not "+infinity %". */
export function trendPercent(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Calendar ranges for "this month" and "last month" from a Dhaka
 * date string (YYYY-MM-DD). Pure calendar math — no clock, no
 * timezone — so the ranges are exact at month boundaries. */
export function monthRanges(todayISO: string): {
  monthStart: string;
  monthEnd: string;
  prevStart: string;
  prevEnd: string;
} {
  const year = Number(todayISO.slice(0, 4));
  const month = Number(todayISO.slice(5, 7)); // 1-12
  const pad = (n: number) => String(n).padStart(2, "0");
  const monthStart = `${year}-${pad(month)}-01`;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevStart = `${prevYear}-${pad(prevMonth)}-01`;
  // Date.UTC(y, m, 0) is the last day of month m (1-based m).
  const prevDays = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const prevEnd = `${prevYear}-${pad(prevMonth)}-${pad(prevDays)}`;
  return { monthStart, monthEnd: todayISO, prevStart, prevEnd };
}

/** The day before a Dhaka date string (YYYY-MM-DD), calendar math. */
export function previousDay(todayISO: string): string {
  const d = new Date(`${todayISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export type SalesChartPoint = { date: string; label: string; net: number };

/** Fill a sales-by-day series so every day in the range appears —
 * days with no sales get 0, so the chart line never has gaps. */
export function fillSalesByDay(
  rows: { day: string; net_sales: number }[],
  from: string,
  to: string,
): SalesChartPoint[] {
  const byDay = new Map(rows.map((row) => [row.day, row.net_sales]));
  const points: SalesChartPoint[] = [];
  const cursor = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10);
    const month = Number(date.slice(5, 7));
    const day = Number(date.slice(8, 10));
    points.push({
      date,
      label: `${day} ${MONTH_SHORT[month - 1]}`,
      net: byDay.get(date) ?? 0,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return points;
}
