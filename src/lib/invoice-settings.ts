import { formatPhoneDisplay } from "@/lib/phone-display";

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
  "show_branch",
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
  show_branch: true,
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

/**
 * Pharmacy mobile with the Bangladesh country code in front
 * (owner, 2026-12-31) — shared display formatter, see
 * phone-display.ts.
 */
export const invoicePhoneWithCountryCode = formatPhoneDisplay;

/**
 * The branch + mobile line under the address. Branch and phone are
 * separate switches (owner, 2026-12-31): branch on + phone off shows
 * the branch alone, branch off + phone on shows "Mobile: …" only,
 * both off shows no line. The branch name is skipped when it is the
 * pharmacy name itself, so it never repeats.
 */
export function invoiceContactLine({
  settings,
  branchName,
  pharmacyName,
  phone,
  mobileLabel,
}: {
  settings: Pick<InvoiceSettings, "show_branch" | "show_phone">;
  branchName?: string | null;
  pharmacyName: string;
  phone?: string | null;
  mobileLabel: string;
}): string {
  return [
    settings.show_branch && branchName && branchName !== pharmacyName
      ? branchName
      : "",
    settings.show_phone && phone
      ? `${mobileLabel}: ${invoicePhoneWithCountryCode(phone)}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
