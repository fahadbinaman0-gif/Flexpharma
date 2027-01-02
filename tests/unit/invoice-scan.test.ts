import { describe, expect, it } from "vitest";
import {
  convertScannedLine, invoiceTotalsMismatch, isDuplicateInvoice,
  matchScannedMedicine, mergeScannedInvoices, missingFields,
  normaliseExpiry, parseScannedInvoice, type ScannedInvoiceItem,
} from "@/lib/invoice-scan";

const sample = JSON.stringify({
  supplier_name: "Square Distributor", supplier_phone: "01700000000",
  invoice_no: "INV-9001", invoice_date: "2027-01-01",
  items: [
    { brand: "Napa", strength: "500 mg", generic: "Paracetamol", company: "Beximco", form: "Tablet",
      qty: 20, unit: "strip", pack_size: 10, batch_no: "B123", expiry: "12/2028",
      purchase_price: 160, selling_price: 200, line_total: 3200, confidence: 0.95 },
    { brand: "Seclo", strength: "20 mg", generic: "Omeprazole", company: "Square", form: "Capsule",
      qty: 5, unit: "pcs", pack_size: null, batch_no: null, expiry: null,
      purchase_price: 7, selling_price: null, line_total: 35, confidence: 0.9 },
  ],
  subtotal: 3235, discount: 0, total: 3235, due: 3235, confidence: 0.92,
});

describe("invoice scan parsing", () => {
  it("parses header, items, totals; expiry month-end", () => {
    const inv = parseScannedInvoice(sample)!;
    expect(inv.supplierName).toBe("Square Distributor");
    expect(inv.items).toHaveLength(2);
    expect(inv.items[0].expiryDate).toBe("2028-12-31");
    expect(inv.total).toBe(3235);
  });
  it("never invents missing batch/expiry/price", () => {
    const inv = parseScannedInvoice(sample)!;
    expect(inv.items[1].batchNo).toBeNull();
    expect(missingFields(inv.items[1], true, "10")).toEqual(
      expect.arrayContaining(["batch", "expiry", "sellingPrice"]));
  });
  it("normaliseExpiry handles MM/YY and rejects junk", () => {
    expect(normaliseExpiry("6/28")).toBe("2028-06-30");
    expect(normaliseExpiry("soon")).toBeNull();
  });
  it("merges pages: header first, items appended, total last", () => {
    const a = parseScannedInvoice(sample)!;
    const b = parseScannedInvoice(JSON.stringify({ items: a.items.slice(0, 1), total: 9999, confidence: 0.9 }))!;
    const merged = mergeScannedInvoices([a, b]);
    expect(merged.items).toHaveLength(3);
    expect(merged.invoiceNo).toBe("INV-9001");
    expect(merged.total).toBe(9999);
  });
});

describe("qty conversion", () => {
  const strip = parseScannedInvoice(sample)!.items[0];
  it("20 strips x10 = 200 pcs, price per piece", () => {
    const c = convertScannedLine(strip, null)!;
    expect(c.pieces).toBe(200);
    expect(c.purchasePerPiece).toBe(16);
    expect(c.sellingPerPiece).toBe(20);
  });
  it("strip without pack size anywhere does not guess", () => {
    const item: ScannedInvoiceItem = { ...strip, packSize: null };
    expect(convertScannedLine(item, null)).toBeNull();
    expect(convertScannedLine(item, "10")!.pieces).toBe(200);
    expect(missingFields(item, true, null)).toContain("packSize");
  });
  it("pcs stay pcs", () => {
    const pcs = parseScannedInvoice(sample)!.items[1];
    expect(convertScannedLine(pcs, "10")!.pieces).toBe(5);
  });
});

describe("totals, duplicate, matching", () => {
  it("totals match / mismatch", () => {
    const inv = parseScannedInvoice(sample)!;
    expect(invoiceTotalsMismatch(inv)).toBe(false);
    expect(invoiceTotalsMismatch({ ...inv, total: 3000 })).toBe(true);
  });
  it("duplicate supplier+invoice", () => {
    expect(isDuplicateInvoice(
      [{ invoiceNo: "INV-9001", supplierName: "Square Distributor" }],
      "inv 9001", "Square Distributor")).toBe(true);
    expect(isDuplicateInvoice(
      [{ invoiceNo: "INV-9001", supplierName: "Other" }], "INV-9001", "Square")).toBe(false);
  });
  it("matches stocked medicine by brand+strength", () => {
    const item = parseScannedInvoice(sample)!.items[0];
    const match = matchScannedMedicine(item, [
      { id: "1", brandName: "Napa", strength: "500 mg", genericName: "Paracetamol", manufacturer: "Beximco", dosageForm: "Tablet", packSize: "10" },
      { id: "2", brandName: "Napa", strength: "665 mg", genericName: "Paracetamol", manufacturer: "Beximco", dosageForm: "Tablet", packSize: "10" },
    ]);
    expect(match?.entry.id).toBe("1");
    expect(match?.clear).toBe(true);
  });
});
