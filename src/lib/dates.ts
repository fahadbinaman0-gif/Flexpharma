import type { Locale } from "@/lib/i18n/dictionary";

/** All dates are displayed in the Asia/Dhaka timezone. */
export const DHAKA_TIME_ZONE = "Asia/Dhaka";

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function tagFor(locale: Locale): string {
  return locale === "bn" ? "bn-BD" : "en-GB";
}

/** Today's date as YYYY-MM-DD in Asia/Dhaka (not UTC). */
export function todayDhakaISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: DHAKA_TIME_ZONE,
  }).format(new Date());
}

/** Days in a month (1-indexed month), leap-year aware: Feb 2028 has 29. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export type DateParts = { day: string; month: string; year: string };

/**
 * Date-of-birth picking, Day / Month / Year order: applies one part
 * change to the parts picked so far and returns the parts to keep plus
 * the YYYY-MM-DD value ("" until all three are picked). The day is
 * clamped to the chosen month and year, so 31 February becomes 28
 * (29 in a leap year) instead of an invalid date. The parts are kept
 * separately from the value on purpose: a half-picked date (month
 * chosen, year not yet) must stay visible in the dropdowns — deriving
 * the dropdowns from the value alone snaps a first pick back to "—".
 */
export function dobPick(
  parts: DateParts,
  change: Partial<DateParts>,
): { parts: DateParts; value: string } {
  const next = { ...parts, ...change };
  if (!next.day || !next.month || !next.year) {
    return { parts: next, value: "" };
  }
  const day = Math.min(
    Number(next.day),
    daysInMonth(Number(next.year), Number(next.month)),
  );
  const clamped = { ...next, day: String(day).padStart(2, "0") };
  return { parts: clamped, value: `${next.year}-${next.month}-${clamped.day}` };
}

/**
 * Split a YYYY-MM-DD value into Day / Month / Year parts for a
 * dropdown date field. Anything that is not a full date parses to
 * all-blank parts, so a missing default never shows a wrong date.
 */
export function parseDateParts(value: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return {
    day: match?.[3] ?? "",
    month: match?.[2] ?? "",
    year: match?.[1] ?? "",
  };
}

export type TimeParts = { hour: string; minute: string; period: string };

export type OpeningHoursParts = {
  openHour: string;
  openMinute: string;
  openPeriod: string;
  closeHour: string;
  closeMinute: string;
  closePeriod: string;
};

/** One 12-hour time as "9:00 AM" from the parts the picker offers. */
export function formatTime12(parts: TimeParts): string {
  return `${Number(parts.hour)}:${parts.minute} ${parts.period}`;
}

/**
 * Parse one "9:00 AM" time; anything else parses to blank parts, so
 * a missing or old free-text value never shows a wrong time.
 */
export function parseTime12(text: string): TimeParts {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(text.trim());
  if (!match) return { hour: "", minute: "", period: "" };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    return { hour: "", minute: "", period: "" };
  }
  return {
    hour: String(hour),
    minute: match[2],
    period: match[3].toUpperCase(),
  };
}

/**
 * Split a stored "9:00 AM - 10:00 PM" opening-hours value into its
 * open/close time parts. Anything that is not that shape parses to
 * all-blank parts.
 */
export function parseOpeningHours(value: string): OpeningHoursParts {
  const blank: OpeningHoursParts = {
    openHour: "",
    openMinute: "",
    openPeriod: "",
    closeHour: "",
    closeMinute: "",
    closePeriod: "",
  };
  const [open, close] = value.split(/\s*[-–]\s*/);
  if (!open || !close) return blank;
  const o = parseTime12(open);
  const c = parseTime12(close);
  if (!o.hour || !c.hour) return blank;
  return {
    openHour: o.hour,
    openMinute: o.minute,
    openPeriod: o.period,
    closeHour: c.hour,
    closeMinute: c.minute,
    closePeriod: c.period,
  };
}

/**
 * Opening-hours picking: applies one part change to the parts picked
 * so far and returns the parts to keep plus the "9:00 AM - 10:00 PM"
 * value ("" until both times are fully picked). The parts are kept
 * separately from the value on purpose: a half-picked time must stay
 * visible in the dropdowns — deriving them from the value alone
 * snaps a first pick back to "—".
 */
export function openingHoursPick(
  parts: OpeningHoursParts,
  change: Partial<OpeningHoursParts>,
): { parts: OpeningHoursParts; value: string } {
  const next = { ...parts, ...change };
  const open: TimeParts = {
    hour: next.openHour,
    minute: next.openMinute,
    period: next.openPeriod,
  };
  const close: TimeParts = {
    hour: next.closeHour,
    minute: next.closeMinute,
    period: next.closePeriod,
  };
  const complete = (t: TimeParts) => t.hour && t.minute && t.period;
  if (!complete(open) || !complete(close)) {
    return { parts: next, value: "" };
  }
  return {
    parts: next,
    value: `${formatTime12(open)} - ${formatTime12(close)}`,
  };
}

/** e.g. en: 29 Nov 2026 · bn: ২৯ নভে ২০২৬ */
export function formatDateBD(value: Date | string, locale: Locale = "en"): string {
  return new Intl.DateTimeFormat(tagFor(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DHAKA_TIME_ZONE,
  }).format(toDate(value));
}

/** e.g. en: Nov 2026 · bn: নভে ২০২৬ — short expiry for compact rows. */
export function formatMonthYearBD(
  value: Date | string,
  locale: Locale = "en",
): string {
  return new Intl.DateTimeFormat(tagFor(locale), {
    month: "short",
    year: "numeric",
    timeZone: DHAKA_TIME_ZONE,
  }).format(toDate(value));
}

/** e.g. en: 29 Nov 2026, 10:05 · bn: ২৯ নভে ২০২৬, ১০:০৫ */
export function formatDateTimeBD(value: Date | string, locale: Locale = "en"): string {
  return new Intl.DateTimeFormat(tagFor(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DHAKA_TIME_ZONE,
  }).format(toDate(value));
}

/** e.g. en: 10:05 · bn: ১০:০৫ (24-hour, Dhaka time) */
export function formatTimeBD(value: Date | string, locale: Locale = "en"): string {
  return new Intl.DateTimeFormat(tagFor(locale), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DHAKA_TIME_ZONE,
  }).format(toDate(value));
}
