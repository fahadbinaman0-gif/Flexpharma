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
