import PDFDocument from "pdfkit";
import { formatDateBD, formatTimeBD } from "@/lib/dates";
import { medicineDisplayName } from "@/lib/search";
import type { InvoiceSettings } from "@/lib/invoice-settings";
import type { SaleWithItems } from "@/lib/server/sales";
import type { OrganizationRow } from "@/lib/supabase/database.types";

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
  /** Which header lines appear (Settings → Invoice). The pharmacy
   * name is always shown; the QR code is not in the PDF — the QR on
   * the printed invoice points here. */
  settings: InvoiceSettings;
};

export function buildInvoicePdf({
  sale,
  pharmacy,
  branchName,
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
      doc.moveDown(0.5);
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
    const contact = [
      branchName && branchName !== pharmacy.name ? branchName : "",
      pharmacy.phone,
    ]
      .filter(Boolean)
      .join(" · ");
    if (settings.show_phone && contact) {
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

    center(pdfSafe(sale.invoice_no), 12, true);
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
      kv("Phone", pdfSafe(sale.customer_phone));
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

    // Items.
    const qtyX = right - 110;
    const amountX = right - 70;
    {
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(gray);
      doc.text("Item", left, y);
      doc.text("Qty", qtyX, y, { width: 40, align: "right" });
      doc.text("Amount", amountX, y, { width: 70, align: "right" });
      doc.fillColor("#000000");
      doc.moveDown(0.5);
    }
    solidLine();
    for (const item of sale.sale_items) {
      const medicine = item.medicines;
      const name = pdfSafe(
        medicineDisplayName(medicine.brand_name, medicine.strength),
      );
      const detail = pdfSafe(
        `Batch ${item.batch_no} · ${formatTk(item.unit_price)} each`,
      );
      const y = doc.y;
      // Qty/amount first: they sit on the name's line (y), and drawing
      // them last would leave the cursor after the first line, so the
      // next item would start on top of the detail line below.
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#000000")
        .text(String(item.quantity), qtyX, y, { width: 40, align: "right" });
      doc.text(formatTk(item.line_total), amountX, y, {
        width: 70,
        align: "right",
      });
      doc.font("Helvetica-Bold").fontSize(10).text(name, left, y, {
        width: qtyX - left - 8,
      });
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(gray)
        .text(detail, left, doc.y, { width: qtyX - left - 8 });
      doc.fillColor("#000000");
      doc.moveDown(0.5);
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
