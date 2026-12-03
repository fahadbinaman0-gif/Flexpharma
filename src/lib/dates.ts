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

/** e.g. en: 29 Nov 2026 · bn: ২৯ নভে ২০২৬ */
export function formatDateBD(value: Date | string, locale: Locale = "en"): string {
  return new Intl.DateTimeFormat(tagFor(locale), {
    day: "numeric",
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
