/**
 * Pure dashboard helpers — no database, no React. The dashboard page
 * uses them to turn raw report rows into chart data and trend badges.
 */
import type { Locale } from "@/lib/i18n/dictionary";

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

/** Shift a Dhaka date string (YYYY-MM-DD) by whole days, calendar
 * math only — exact across month and year boundaries. */
export function addDaysISO(dateISO: string, days: number): string {
  const d = new Date(`${dateISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The last 7 Dhaka days including today, as an inclusive range. */
export function last7DaysRange(todayISO: string): {
  from: string;
  to: string;
} {
  return { from: addDaysISO(todayISO, -6), to: todayISO };
}

/**
 * Average basket: today's net sales total divided by today's sale
 * count — the exact same two figures the "Sales today" card shows
 * (completed sales only, total minus returns on a sale-date basis),
 * so the three numbers always agree with each other.
 *
 * Paisa-exact: the total is converted to whole paisa first and the
 * division is integer maths, rounded half-up (a half paisa rounds
 * away from zero, so a negative net mirrors a positive one). No
 * sales today is 0, matching the other cards' ৳0.00 empty value —
 * never NaN or Infinity. Display only; nothing is stored.
 */
export function averageBasket(total: number, count: number): number {
  if (count <= 0 || !Number.isFinite(total)) return 0;
  const totalPaisa = Math.round(total * 100);
  const sign = totalPaisa < 0 ? -1 : 1;
  const absPaisa = Math.abs(totalPaisa);
  const quotient = Math.floor(absPaisa / count);
  const remainder = absPaisa - quotient * count;
  const rounded = remainder * 2 >= count ? quotient + 1 : quotient;
  return (sign * rounded) / 100;
}

export type RevenueDayPoint = {
  date: string;
  /** Axis label, e.g. "Fri 11" / "১১ শুক্র". */
  label: string;
  /** Tooltip label, e.g. "Fri, 11 Dec 2026". */
  fullLabel: string;
  net: number;
  isToday: boolean;
};

/**
 * The "Revenue — last 7 days" series: one point per Dhaka day for
 * the 7 days ending today, zero-filled so a day with no sales shows
 * a 0 bar instead of a gap. Rows outside the range are ignored.
 * Labels are calendar labels for the Dhaka date itself (formatted
 * from noon UTC), in the reader's language.
 */
export function revenueLast7Days(
  rows: { day: string; net_sales: number }[],
  todayISO: string,
  locale: Locale,
): RevenueDayPoint[] {
  const { from } = last7DaysRange(todayISO);
  const byDay = new Map(rows.map((row) => [row.day, row.net_sales]));
  const tag = locale === "bn" ? "bn-BD" : "en-GB";
  const axisFormat = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const fullFormat = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const points: RevenueDayPoint[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDaysISO(from, offset);
    const noon = new Date(`${date}T12:00:00Z`);
    points.push({
      date,
      label: axisFormat.format(noon),
      fullLabel: fullFormat.format(noon),
      net: byDay.get(date) ?? 0,
      isToday: date === todayISO,
    });
  }
  return points;
}

/**
 * Net sales per Dhaka day from raw sale rows — the staff dashboard
 * path, where the owner/manager report RPC is not available. It
 * mirrors report_sales_by_day exactly: completed sales only, each
 * sale bucketed by its Dhaka calendar date, net = total minus the
 * refunds for returns of that sale (sale-date basis, so a return
 * recorded later still reduces its own sale's day). Part-paid baki
 * counts at the full sale total, exactly as the revenue cards do —
 * this is revenue, not cash collected. Sums are paisa integers, so
 * the buckets never drift by a float fraction.
 */
export function bucketNetSalesByDhakaDay(
  sales: {
    id: string;
    status: string;
    total: number;
    created_at: string;
  }[],
  returnsBySaleId: ReadonlyMap<string, number>,
  from: string,
  to: string,
): { day: string; net_sales: number }[] {
  const dayFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Dhaka",
  });
  const paisaByDay = new Map<string, number>();
  for (const sale of sales) {
    if (sale.status !== "completed") continue;
    const day = dayFormat.format(new Date(sale.created_at));
    if (day < from || day > to) continue;
    const netPaisa =
      Math.round(Number(sale.total) * 100) -
      Math.round((returnsBySaleId.get(sale.id) ?? 0) * 100);
    paisaByDay.set(day, (paisaByDay.get(day) ?? 0) + netPaisa);
  }
  return [...paisaByDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, paisa]) => ({ day, net_sales: paisa / 100 }));
}
