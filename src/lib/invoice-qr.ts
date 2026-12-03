import { formatBDT } from "@/lib/money";
import { formatDateTimeBD } from "@/lib/dates";

/**
 * What the QR code on an invoice holds: the receipt's own details
 * as plain text, so any phone camera shows them — no login, no
 * link. The invoice page never publishes a public invoice URL, so
 * a link QR would open a login wall for customers.
 */
export function invoiceQrText({
  pharmacyName,
  invoiceNo,
  createdAt,
  total,
  paidAmount,
}: {
  pharmacyName: string;
  invoiceNo: string;
  createdAt: string;
  total: number | string;
  paidAmount: number | string;
}): string {
  return [
    pharmacyName,
    `Invoice: ${invoiceNo}`,
    `Date: ${formatDateTimeBD(createdAt)}`,
    `Total: ${formatBDT(total)}`,
    `Paid: ${formatBDT(paidAmount)}`,
  ].join("\n");
}
