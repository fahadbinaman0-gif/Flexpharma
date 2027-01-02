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
const invoiceSettingsForm = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/settings/invoice-settings-form.tsx",
  ),
  "utf8",
);

describe("Invoice view", () => {
  it("keeps Qty and Amount apart with padding", () => {
    expect(invoiceView).toContain(
      'className="whitespace-nowrap py-1 pl-2 text-right align-top"',
    );
    // Qty is the plain number, no strip wording (owner, 2027-01-01).
    expect(invoiceView).toContain("{item.quantity}");
    expect(invoiceView).not.toContain("invoiceQtyLabel");
    expect(invoiceView).toContain("invoiceItemDetailLine({");
    // No batch number on the invoice (owner, 2027-01-01).
    expect(invoiceView).not.toContain("item.batch_no");
    expect(invoiceView).toContain('className="py-1 pl-3 text-right align-top"');
  });

  it("numbers invoice items with a small serial column", () => {
    // Owner, 2027-01-01: kromik number on every invoice item.
    expect(invoiceView).toContain("{t.sales.serial}");
    expect(invoiceView).toContain("sale.sale_items.map((item, index)");
    expect(invoiceView).toContain("{index + 1}");
    expect(invoiceSettingsForm).toContain('w-5 shrink-0 text-[12px]');
  });

  it("shows the item count in the Item header", () => {
    // Owner, 2027-01-01: "Item (3)" — total distinct items.
    expect(invoiceView).toContain(
      "{t.sales.item} ({sale.sale_items.length})",
    );
    expect(invoiceSettingsForm).toContain("{t.sales.item} (2)");
  });

  it("does not print the branch name when it is the pharmacy name", () => {
    // The rule lives in invoiceContactLine (lib/invoice-settings.ts),
    // covered by invoice-settings.test.ts; the view must use it.
    expect(invoiceView).toContain("invoiceContactLine({");
    expect(invoiceView).toContain("branchName,");
    expect(invoiceView).toContain("pharmacyName,");
  });

  it("does not repeat the strength when the brand already ends with it", () => {
    // The name comes from invoiceMedicineName (lib/medicine-labels.ts),
    // built on medicineDisplayName, which also covers a brand that
    // carries only the strength's number ("Amotid 500" + "500 mg") —
    // the old inline endsWith missed that case. It also prefixes the
    // dosage-form abbreviation (Tab. / Cap. / Syp., owner 2026-12-31).
    expect(invoiceView).toContain("invoiceMedicineName(");
    expect(invoiceView).toContain("item.medicines.brand_name,");
    expect(invoiceView).toContain("item.medicines.strength,");
    expect(invoiceView).toContain("item.medicines.dosage_form,");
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
    expect(invoiceView).toContain("settings,");
    expect(invoiceView).toContain("settings.show_drug_license");
    expect(invoiceView).toContain("settings.show_proprietor");
    expect(invoiceView).toContain("settings.show_email");
    expect(invoiceView).toContain("settings.show_qr");
    expect(invoiceView).toContain("proprietorName?: string | null");
    expect(invoiceView).toContain("pharmacyEmail?: string | null");
  });

  it("labels the pharmacy phone as Mobile on the invoice and settings preview", () => {
    // User, 2026-12-31: bare number under the address was unclear.
    expect(invoiceView).toContain("mobileLabel: t.sales.mobile");
    expect(invoiceSettingsForm).toContain("invoiceContactLine({");
    expect(invoiceSettingsForm).toContain(
      "t.invoiceSettings.previewBranchSample",
    );
  });

  it("shows a Due row only when money is still owed", () => {
    // Owner, 2026-12-31: due customers' invoices show the due;
    // fully paid invoices stay unchanged. Current due (sale_due),
    // same number as the sale detail page.
    expect(invoiceView).toContain("dueAmount?: number");
    expect(invoiceView).toContain(
      'sale.status === "completed" && hasInvoiceDue(due)',
    );
    expect(invoiceView).toContain("{showDue ? (");
    expect(invoiceView).toContain("{t.sales.due}");
    expect(invoiceView).toContain("print:text-black");
    expect(invoiceSettingsForm).toContain("{t.sales.due}");
  });

  it("left-aligns the invoice number, header stays centred", () => {
    // Owner, 2026-12-31: invoice number was centred, move it left.
    expect(invoiceView).toContain(
      'className="break-words text-left font-medium">{sale.invoice_no}',
    );
    expect(invoiceSettingsForm).toContain("INV-20261231-00064");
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
    expect(invoiceView).toContain("t.sales.shareWhatsAppDue");
    expect(invoiceView).toContain("WhatsappIcon");
    expect(invoiceView).toContain('target="_blank"');
    expect(invoiceView).toContain('rel="noreferrer"');
    expect(invoiceView).toContain("t.sales.shareWhatsApp");
  });
});
