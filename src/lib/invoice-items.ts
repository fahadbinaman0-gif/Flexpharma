import { shortCompanyName } from "@/lib/medicine-labels";

/**
 * Invoice item rows (owner, 2026-12-31): medicine name carries its
 * form prefix, and the small detail line under it shows the short
 * company name first, then the each price (owner, 2027-01-01).
 * On a big invoice that detail
 * line makes the receipt very long, so past
 * INVOICE_DETAIL_LINE_MAX_ITEMS items the company drops off and
 * only the each price stays (owner correction: each price is
 * useful, keep it). Qty is the plain piece/unit number (owner,
 * 2027-01-01: no strip wording on the invoice) and the batch
 * number is not shown on the invoice (owner, 2027-01-01) — it
 * stays in the sale record only.
 */
export const INVOICE_DETAIL_LINE_MAX_ITEMS = 10;

export function invoiceItemDetailLine({
  itemCount,
  eachLabel,
  company,
}: {
  itemCount: number;
  /** Already-formatted each price, e.g. "৳80.00 each". */
  eachLabel: string;
  company: string | null | undefined;
}): string {
  if (itemCount > INVOICE_DETAIL_LINE_MAX_ITEMS) return eachLabel;
  const shortCompany = shortCompanyName(company);
  return shortCompany ? `${shortCompany} · ${eachLabel}` : eachLabel;
}
