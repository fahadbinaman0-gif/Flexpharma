/**
 * Phone display formatting (owner, 2026-12-31): every displayed
 * Bangladeshi mobile carries the country code — "01862685903"
 * shows as "+88 01862685903". Display only: stored values, input
 * fields, validation, search and tel:/WhatsApp hrefs keep the raw
 * number. Idempotent — a number already carrying +88 / +880 / 880
 * normalises to the same form, never double-prefixed. Empty,
 * invalid or short values are shown as-is.
 */
export function formatPhoneDisplay(phone?: string | null): string {
  const raw = (phone ?? "").trim();
  if (!raw) return "";
  const compact = raw.replace(/[\s-]/g, "");
  // +8801XXXXXXXXX / +8801862685903 style stored values.
  if (/^\+8801\d{9}$/.test(compact)) {
    return `+88 ${compact.slice(3)}`;
  }
  if (/^8801\d{9}$/.test(compact)) {
    return `+88 ${compact.slice(2)}`;
  }
  if (/^01\d{9}$/.test(compact)) {
    return `+88 ${compact}`;
  }
  return raw;
}
