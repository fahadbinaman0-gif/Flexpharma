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

/**
 * Compact BDT for tight list rows: whole taka drops the ".00"
 * ("৳650" not "৳650.00") so the price chip never squeezes the
 * medicine name; paisa amounts keep both decimals ("৳12.50").
 */
export function formatBDTCompact(
  amount: number | string,
  locale: Locale = "en",
): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(value) ? value : 0;
  const tag = locale === "bn" ? "bn-BD" : "en-BD";
  const digits = Number.isInteger(safe) ? 0 : 2;
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency: "BDT",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}

/**
 * Plain BDT number without the currency symbol. Whole taka drops
 * the ".00" ("499", "1,999" — plan prices read clean, owner
 * 2026-12-23); paisa amounts keep both decimals ("222.10").
 */
export function formatBDTNumber(amount: number | string, locale: Locale = "en"): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(value) ? value : 0;
  const tag = locale === "bn" ? "bn-BD" : "en-BD";
  const digits = Number.isInteger(safe) ? 0 : 2;
  return new Intl.NumberFormat(tag, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(safe);
}
