import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the invoice (Phase 5), from the user's printed
 * receipt (INV-20261202-00021, 2026-12-02): the Qty and Amount
 * columns ran together as "6৳720.00" on the 80mm receipt, the
 * branch line repeated the pharmacy name when the branch carried
 * the old name, and a brand that already ends with its strength
 * printed the strength twice ("Thyrox 100 mcg 100 mcg"). This
 * does not prove the print looks right — that needs the live
 * check — it only proves the view shipped with the required pieces.
 */
const invoiceView = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/sales/invoice-view.tsx",
  ),
  "utf8",
);

describe("Invoice view", () => {
  it("keeps Qty and Amount apart with padding", () => {
    expect(invoiceView).toContain('className="py-2 pl-2 text-right"');
    expect(invoiceView).toContain('className="py-2 pl-3 text-right"');
  });

  it("does not print the branch name when it is the pharmacy name", () => {
    expect(invoiceView).toContain(
      "branchName && branchName !== pharmacyName",
    );
  });

  it("does not repeat the strength when the brand already ends with it", () => {
    // The name comes from medicineDisplayName (lib/search.ts), which
    // also covers a brand that carries only the strength's number
    // ("Amotid 500" + "500 mg") — the old inline endsWith missed
    // that case.
    expect(invoiceView).toContain("medicineDisplayName(");
    expect(invoiceView).toContain("item.medicines.brand_name,");
    expect(invoiceView).toContain("item.medicines.strength,");
  });

  it("shows the drug license on the invoice when set, and hides it when blank", () => {
    expect(invoiceView).toContain("t.sales.drugLicense");
    expect(invoiceView).toContain(
      "settings.show_drug_license && drugLicense ? (",
    );
    expect(invoiceView).toContain("drugLicense?: string | null");
  });

  it("shows each header line only when its invoice setting is on", () => {
    // Settings → Invoice (user, 2026-12-04): the proprietor and
    // email are off by default, but the Owner can switch them on.
    expect(invoiceView).toContain("settings.show_address");
    expect(invoiceView).toContain("settings.show_phone");
    expect(invoiceView).toContain("settings.show_drug_license");
    expect(invoiceView).toContain("settings.show_proprietor");
    expect(invoiceView).toContain("settings.show_email");
    expect(invoiceView).toContain("settings.show_qr");
    expect(invoiceView).toContain("proprietorName?: string | null");
    expect(invoiceView).toContain("pharmacyEmail?: string | null");
  });

  it("shares the invoice on WhatsApp without embedding a phone number", () => {
    // wa.me/?text=… opens the share picker; the sale's customer
    // phone is free text and must never be trusted as the recipient.
    expect(invoiceView).toContain("publicUrl?: string");
    expect(invoiceView).toContain("buildWhatsAppShareUrl(");
    expect(invoiceView).toContain("t.sales.shareWhatsAppText");
    expect(invoiceView).toContain('.replace("{invoice}", sale.invoice_no)');
    expect(invoiceView).toContain('.replace("{pharmacy}", pharmacyName)');
    expect(invoiceView).toContain('.replace("{total}", formatBDT(sale.total))');
    expect(invoiceView).toContain('.replace("{url}", publicUrl)');
    expect(invoiceView).toContain("WhatsappIcon");
    expect(invoiceView).toContain('target="_blank"');
    expect(invoiceView).toContain('rel="noreferrer"');
    expect(invoiceView).toContain("t.sales.shareWhatsApp");
  });
});
