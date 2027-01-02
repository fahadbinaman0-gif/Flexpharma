import PDFDocument from "pdfkit";
import { formatDateBD, formatTimeBD } from "@/lib/dates";
import { invoiceMedicineName } from "@/lib/medicine-labels";
import { invoiceItemDetailLine } from "@/lib/invoice-items";
import { hasInvoiceDue } from "@/lib/invoice-due";
import {
  invoiceContactLine,
  type InvoiceSettings,
} from "@/lib/invoice-settings";
import type { SaleWithItems } from "@/lib/server/sales";
import type { OrganizationRow } from "@/lib/supabase/database.types";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * The public invoice PDF (GET /i/[sale-id]). English only, Helvetica:
 * pdfkit's built-in fonts cannot draw Bengali, so anything outside
 * WinAnsi is stripped (see pdfSafe) and amounts use "Tk" instead of
 * the ৳ sign. The QR on a printed invoice points here, so a phone
 * that scans it opens this PDF with no login.
 */

/** Strip characters Helvetica cannot draw (Bengali, ৳, emoji, …). */
export function pdfSafe(text: string): string {
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

export function formatTk(amount: number | string): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  return `Tk ${new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  card: "Card",
  other: "Other",
};

export type InvoicePdfInput = {
  sale: SaleWithItems;
  pharmacy: Pick<
    OrganizationRow,
    | "name"
    | "phone"
    | "address"
    | "drug_license_no"
    | "proprietor_name"
    | "email"
  >;
  branchName: string;
  /** Current due (total − returns − net payments); row shown only
   * when > 0. Falls back to total − paid when omitted. */
  dueAmount?: number;
  /** Which header lines appear (Settings → Invoice). The pharmacy
   * name is always shown; the QR code is not in the PDF — the QR on
   * the printed invoice points here. */
  settings: InvoiceSettings;
};

export function buildInvoicePdf({
  sale,
  pharmacy,
  branchName,
  dueAmount,
  settings,
}: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;
    const width = right - left;
    const gray = "#555555";
    const red = "#dc2626";

    const dashedLine = () => {
      doc.moveDown(0.5);
      const y = doc.y;
      doc.dash(4, { space: 4 }).moveTo(left, y).lineTo(right, y).stroke();
      doc.undash();
      doc.moveDown(0.5);
    };

    const solidLine = () => {
      const y = doc.y;
      doc.moveTo(left, y).lineTo(right, y).stroke();
      doc.moveDown(0.5);
    };

    /** Label left (grey), value right (black), on one line. */
    const kv = (label: string, value: string, boldValue = false) => {
      const y = doc.y;
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(gray)
        .text(label, left, y);
      doc
        .font(boldValue ? "Helvetica-Bold" : "Helvetica")
        .fillColor("#000000")
        .text(value, left, y, { width, align: "right" });
      doc.moveDown(0.35);
    };

    const center = (text: string, size: number, bold = false) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(size)
        .fillColor("#000000")
        .text(text, { align: "center" });
    };

    // Header — receipt style, like the on-screen invoice. Which
    // lines appear is the Owner's choice (Settings → Invoice).
    center("INVOICE", 18, true);
    doc.moveDown(0.5);
    center(pdfSafe(pharmacy.name), 14, true);
    doc.moveDown(0.25);
    doc.font("Helvetica").fontSize(10).fillColor(gray);
    if (settings.show_address && pharmacy.address) {
      doc.text(pdfSafe(pharmacy.address), { align: "center" });
    }
    const contact = invoiceContactLine({
      settings,
      branchName,
      pharmacyName: pharmacy.name,
      phone: pharmacy.phone,
      mobileLabel: "Mobile",
    });
    if (contact) {
      doc.text(pdfSafe(contact), { align: "center" });
    }
    if (settings.show_drug_license && pharmacy.drug_license_no) {
      doc.text(`Drug Lic. No.: ${pdfSafe(pharmacy.drug_license_no)}`, {
        align: "center",
      });
    }
    if (settings.show_proprietor && pharmacy.proprietor_name) {
      doc.text(`Proprietor: ${pdfSafe(pharmacy.proprietor_name)}`, {
        align: "center",
      });
    }
    if (settings.show_email && pharmacy.email) {
      doc.text(pdfSafe(pharmacy.email), { align: "center" });
    }
    doc.fillColor("#000000");

    dashedLine();

    // Invoice number left-aligned (owner, 2026-12-31), matching the
    // on-screen invoice; the header above stays centred.
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#000000")
      .text(pdfSafe(sale.invoice_no), left, doc.y, { width });
    doc.moveDown(0.5);
    {
      const y = doc.y;
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(gray)
        .text(`Date: ${formatDateBD(sale.created_at)}`, left, y);
      doc
        .fillColor("#000000")
        .text(formatTimeBD(sale.created_at), left, y, {
          width,
          align: "right",
        });
      doc.moveDown(0.5);
    }
    const customerName = pdfSafe(sale.customer_name ?? "").trim();
    kv("Customer", customerName || "Walk-in");
    if (sale.customer_phone) {
      kv("Phone", pdfSafe(formatPhoneDisplay(sale.customer_phone)));
    }
    kv("Payment", PAYMENT_LABELS[sale.payment_method] ?? "Other");
    if (sale.status === "returned") {
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(red)
        .text("RETURNED", { align: "center" });
      doc.fillColor("#000000");
      doc.moveDown(0.5);
    }

    dashedLine();

    // Items. Serial number column (owner, 2027-01-01), matching
    // the on-screen invoice.
    const itemX = left + 28;
    const qtyX = right - 150;
    const amountX = right - 70;
    {
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(gray);
      doc.text("No.", left, y);
      // Item count in the header (owner, 2027-01-01): "Item (3)".
      doc.text(`Item (${sale.sale_items.length})`, itemX, y);
      doc.text("Qty", qtyX, y, { width: 80, align: "right" });
      doc.text("Amount", amountX, y, { width: 70, align: "right" });
      doc.fillColor("#000000");
      doc.moveDown(0.5);
    }
    solidLine();
    for (const [index, item] of sale.sale_items.entries()) {
      const medicine = item.medicines;
      const name = pdfSafe(
        invoiceMedicineName(
          medicine.brand_name,
          medicine.strength,
          medicine.dosage_form,
        ),
      );
      const detail = pdfSafe(
        invoiceItemDetailLine({
          itemCount: sale.sale_items.length,
          eachLabel: `${formatTk(item.unit_price)} each`,
          company: medicine.manufacturer,
        }),
      );
      const y = doc.y;
      // Qty/amount first: they sit on the name's line (y), and drawing
      // them last would leave the cursor after the first line, so the
      // next item would start on top of the detail line below.
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#000000")
        .text(
          String(item.quantity),
          qtyX,
          y,
          { width: 80, align: "right" },
        );
      doc.text(formatTk(item.line_total), amountX, y, {
        width: 70,
        align: "right",
      });
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(gray)
        .text(String(index + 1), left, y, { width: 24 });
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#000000")
        .text(name, itemX, y, {
          width: qtyX - itemX - 8,
        });
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(gray)
        .text(detail, itemX, doc.y, { width: qtyX - itemX - 8 });
      doc.fillColor("#000000");
      doc.moveDown(0.25);
    }

    dashedLine();

    kv("Subtotal", formatTk(sale.subtotal));
    kv("Discount", `- ${formatTk(sale.discount)}`);
    {
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(12).fillColor("#000000");
      doc.text("Total", left, y);
      doc.text(formatTk(sale.total), left, y, { width, align: "right" });
      doc.moveDown(0.75);
    }
    kv(
      `Paid (${PAYMENT_LABELS[sale.payment_method] ?? "Other"})`,
      formatTk(sale.paid_amount),
    );
    // Due row (owner, 2026-12-31): bold so it reads on a black-and-
    // white print too, red on screen. Fully paid: no row.
    const due =
      dueAmount ??
      Math.max(Number(sale.total) - Number(sale.paid_amount), 0);
    if (sale.status === "completed" && hasInvoiceDue(due)) {
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(12).fillColor(red);
      doc.text("Due", left, y);
      doc.text(formatTk(due), left, y, { width, align: "right" });
      doc.fillColor("#000000");
      doc.moveDown(0.75);
    }

    doc.moveDown(0.5);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(gray)
      .text("Thank you. Please check your medicines before leaving.", {
        align: "center",
      });

    doc.end();
  });
}
