import type { Locale } from "@/lib/i18n/dictionary";

/**
 * BDT display formatting only.
 *
 * Real money maths in later phases is done server-side and stored as
 * PostgreSQL NUMERIC — never with JavaScript floating-point arithmetic.
 * These helpers only turn an already-computed amount into a readable
 * string, and accept a decimal string so callers are not forced to
 * round-trip through a float.
 */

export function formatBDT(amount: number | string, locale: Locale = "en"): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  const tag = locale === "bn" ? "bn-BD" : "en-BD";
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "BDT",
    // "narrowSymbol" renders ৳; the default "symbol" renders "BDT" in Node's ICU.
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

/** Plain BDT number without the currency symbol, e.g. "1,250.00". */
export function formatBDTNumber(amount: number | string, locale: Locale = "en"): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  const tag = locale === "bn" ? "bn-BD" : "en-BD";
  return new Intl.NumberFormat(tag, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}
