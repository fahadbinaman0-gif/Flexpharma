import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import path from "node:path";
import { buildInvoicePdf, formatTk, pdfSafe } from "@/lib/invoice-pdf";
import { resolveInvoiceSettings } from "@/lib/invoice-settings";
import type { SaleWithItems } from "@/lib/server/sales";

/** pdfkit compresses content streams and writes text as hex strings,
 * split at kerning boundaries: [<494e56> 50 <4f494345> 0] TJ is
 * "INVOICE". Inflate the streams, then decode every hex run. */
function pdfText(pdf: Buffer): string {
  const raw = pdf.toString("latin1");
  const out: string[] = [];
  const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    try {
      out.push(inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"));
    } catch {
      // Not a flate stream — skip it.
    }
  }
  const inflated = out.join("\n");
  const decoded: string[] = [];
  const hexRe = /<([0-9a-fA-F]+)>/g;
  let h: RegExpExecArray | null;
  while ((h = hexRe.exec(inflated)) !== null) {
    decoded.push(Buffer.from(h[1], "hex").toString("latin1"));
  }
  return decoded.join("");
}

const sale = {
  id: "5ac7d430-506c-4f71-ac19-be43dbb74621",
  invoice_no: "INV-20261203-00026",
  created_at: "2026-12-03T04:56:00.000Z",
  customer_name: null,
  customer_phone: null,
  payment_method: "cash",
  status: "completed",
  subtotal: 410,
  discount: 5,
  total: 405,
  paid_amount: 405,
  branch_id: "branch-1",
  organization_id: "org-1",
  sale_items: [
    {
      id: "item-1",
      batch_no: "564",
      quantity: 2,
      unit_price: 80,
      line_total: 160,
      medicines: {
        brand_name: "Amotid",
        generic_name: "Amoxicillin",
        strength: "125 mg/1.25 ml",
        dosage_form: "Paediatric Drops",
      },
    },
    {
      id: "item-2",
      batch_no: "563",
      quantity: 1,
      unit_price: 120,
      line_total: 120,
      medicines: {
        brand_name: "Amotid",
        generic_name: "Amoxicillin",
        strength: "125 mg/5 ml",
        dosage_form: "Powder For Suspension",
      },
    },
  ],
} as unknown as SaleWithItems;

const pharmacy = {
  name: "Flexpharma Medicine",
  phone: "01862685903",
  address: "Titas, Cumilla",
  drug_license_no: "Dr563289",
  proprietor_name: "Fahad",
  email: "flexpharmabd@gmail.com",
};

describe("invoice PDF", () => {
  it("builds a real PDF with the invoice's details", async () => {
    const pdf = await buildInvoicePdf({
      sale,
      pharmacy,
      branchName: "Flexpharma Medicine",
      settings: resolveInvoiceSettings(null),
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
    const text = pdfText(pdf);
    expect(text).toContain("INV-20261203-00026");
    expect(text).toContain("INVOICE");
    expect(text).toContain("Tk 405.00");
    expect(text).toContain("Amotid");
    // Serial number column (owner, 2027-01-01).
    expect(text).toContain("No.");
    // Item count in the header (owner, 2027-01-01): 2 sample items.
    expect(text).toContain("Item (2)");
    // Pharmacy phone carries a Mobile label (user, 2026-12-31).
    expect(text).toContain("Mobile: +88 01862685903");
    // Items carry their dosage-form prefix (user, 2026-12-31);
    // Amotid here is Paediatric Drops.
    expect(text).toContain("Drops. Amotid");
    // Defaults (user, 2026-12-04): no proprietor name or email on
    // the invoice — they took too much space on the receipt.
    expect(text).not.toContain("Proprietor");
    expect(text).not.toContain("flexpharmabd@gmail.com");
  });

  it("shows a Due row only when the sale still owes money", async () => {
    // Owner, 2026-12-31: due customers' invoices show the due.
    const duePdf = await buildInvoicePdf({
      sale: { ...sale, total: 1301.5, paid_amount: 500 },
      pharmacy,
      branchName: "Flexpharma Medicine",
      dueAmount: 801.5,
      settings: resolveInvoiceSettings(null),
    });
    const dueText = pdfText(duePdf);
    expect(dueText).toContain("Due");
    expect(dueText).toContain("Tk 801.50");

    const paidPdf = await buildInvoicePdf({
      sale,
      pharmacy,
      branchName: "Flexpharma Medicine",
      dueAmount: 0,
      settings: resolveInvoiceSettings(null),
    });
    expect(pdfText(paidPdf)).not.toContain("Due");
  });

  it("shows short company and plain qty on item rows", async () => {
    // Owner, 2026-12-31 company name; 2027-01-01 qty back to the
    // plain number (10), no strip wording.
    const stripSale = {
      ...sale,
      sale_items: [
        {
          id: "item-strip",
          batch_no: "764",
          quantity: 10,
          unit_price: 80,
          line_total: 800,
          medicines: {
            brand_name: "Candifast",
            generic_name: "Fluconazole",
            strength: "100 mg",
            dosage_form: "Capsule",
            manufacturer: "Square Pharmaceuticals PLC",
            pack_size: "10",
          },
        },
      ],
    } as unknown as SaleWithItems;
    const pdf = await buildInvoicePdf({
      sale: stripSale,
      pharmacy,
      branchName: "Flexpharma Medicine",
      settings: resolveInvoiceSettings(null),
    });
    const text = pdfText(pdf);
    expect(text).not.toContain("1 strip");
    expect(text).toContain("10");
    expect(text).toContain("Square");
    // Company first, each price after (owner, 2027-01-01).
    expect(text.indexOf("Square")).toBeLessThan(text.indexOf("each"));
    expect(text).not.toContain("Batch");
  });

  it("shows the proprietor and email when their invoice switches are on", async () => {
    const pdf = await buildInvoicePdf({
      sale,
      pharmacy,
      branchName: "Flexpharma Medicine",
      settings: {
        ...resolveInvoiceSettings(null),
        show_proprietor: true,
        show_email: true,
      },
    });
    const text = pdfText(pdf);
    expect(text).toContain("Proprietor");
    expect(text).toContain("flexpharmabd@gmail.com");
  });

  it("branch name on the PDF follows its own switch", async () => {
    // Owner, 2026-12-31: branch name selectable in Invoice Settings,
    // separate from the mobile number.
    const branchPharmacy = { ...pharmacy, name: "Flexpharma Medicine Corner" };
    const onPdf = await buildInvoicePdf({
      sale,
      pharmacy: branchPharmacy,
      branchName: "Flexpharma Medicine",
      settings: resolveInvoiceSettings(null),
    });
    expect(pdfText(onPdf)).toContain(
      "Flexpharma Medicine · Mobile: +88 01862685903",
    );
    const offPdf = await buildInvoicePdf({
      sale,
      pharmacy: branchPharmacy,
      branchName: "Flexpharma Medicine",
      settings: { ...resolveInvoiceSettings(null), show_branch: false },
    });
    const offText = pdfText(offPdf);
    expect(offText).toContain("Mobile: +88 01862685903");
    expect(offText).not.toContain("Flexpharma Medicine · Mobile");
  });

  it("uses Tk amounts and strips characters Helvetica cannot draw", () => {
    expect(formatTk(405)).toBe("Tk 405.00");
    expect(formatTk("1230.5")).toBe("Tk 1,230.50");
    expect(pdfSafe("ফাহাদ ৳100")).toBe(" 100");
    expect(pdfSafe("Flexpharma Medicine")).toBe("Flexpharma Medicine");
  });

  it("the invoice QR points at the public PDF and the route serves it without a login", () => {
    const page = readFileSync(
      path.resolve(
        __dirname,
        "../../src/app/(dashboard)/sales/[id]/invoice/page.tsx",
      ),
      "utf8",
    );
    expect(page).toContain("QRCode.toDataURL");
    expect(page).toContain("/i/${sale.id}");
    expect(page).not.toContain("invoiceQrText");
    const route = readFileSync(
      path.resolve(__dirname, "../../src/app/i/[id]/route.ts"),
      "utf8",
    );
    expect(route).toContain("createAdminClient");
    expect(route).toContain("application/pdf");
    expect(route).toContain('inline; filename="');
    expect(route).not.toContain("requireMembership");
  });
});
