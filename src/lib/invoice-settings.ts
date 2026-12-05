/**
 * Invoice settings — which lines appear on the invoice, on screen
 * and on the PDF. One JSONB column on organizations; the resolver
 * merges whatever is stored over the defaults, so old rows ({} or
 * NULL) and partial saves behave as the invoice the user already
 * has. The pharmacy name is always shown and has no switch.
 *
 * Defaults (user, 2026-12-04): proprietor and email OFF — they took
 * too much space on the receipt — everything else ON.
 */
export const INVOICE_SETTING_KEYS = [
  "show_address",
  "show_phone",
  "show_drug_license",
  "show_proprietor",
  "show_email",
  "show_qr",
] as const;

export type InvoiceSettingKey = (typeof INVOICE_SETTING_KEYS)[number];

export type InvoiceSettings = Record<InvoiceSettingKey, boolean>;

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  show_address: true,
  show_phone: true,
  show_drug_license: true,
  show_proprietor: false,
  show_email: false,
  show_qr: true,
};

/** Merge stored JSONB (null, {} or partial) over the defaults. */
export function resolveInvoiceSettings(value: unknown): InvoiceSettings {
  const stored =
    value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const resolved = { ...DEFAULT_INVOICE_SETTINGS };
  for (const key of INVOICE_SETTING_KEYS) {
    if (typeof stored[key] === "boolean") resolved[key] = stored[key];
  }
  return resolved;
}
