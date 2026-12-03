import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { invoiceQrText } from "@/lib/invoice-qr";

describe("invoice QR", () => {
  it("encodes the receipt's own details as plain text", () => {
    expect(
      invoiceQrText({
        pharmacyName: "Flexpharma Medicine",
        invoiceNo: "INV-20261203-00026",
        createdAt: "2026-12-03T04:56:00.000Z",
        total: 405,
        paidAmount: 405,
      }),
    ).toBe(
      [
        "Flexpharma Medicine",
        "Invoice: INV-20261203-00026",
        "Date: 3 Dec 2026, 10:56",
        "Total: ৳405.00",
        "Paid: ৳405.00",
      ].join("\n"),
    );
  });

  it("the invoice page draws the QR on the server and the view shows it", () => {
    const page = readFileSync(
      path.resolve(
        __dirname,
        "../../src/app/(dashboard)/sales/[id]/invoice/page.tsx",
      ),
      "utf8",
    );
    expect(page).toContain("QRCode.toDataURL");
    expect(page).toContain("invoiceQrText");
    expect(page).toContain("qrDataUrl={qrDataUrl}");
    expect(page).not.toContain("qrserver");
    expect(page).not.toContain("api.qrserver");
    const view = readFileSync(
      path.resolve(__dirname, "../../src/components/sales/invoice-view.tsx"),
      "utf8",
    );
    expect(view).toContain("qrDataUrl");
    expect(view).toContain('src={qrDataUrl}');
    // Receipt-style top only: title, dashed divider, date + time split.
    expect(view).toContain("uppercase tracking-wide");
    expect(view).toContain("border-t border-dashed");
    expect(view).toContain("formatTimeBD");
    expect(view).toContain("formatDateBD");
  });
});
