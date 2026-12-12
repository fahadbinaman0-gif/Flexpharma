import { describe, expect, it } from "vitest";
import {
  lineTotal,
  purchaseItemSchema,
  purchaseItemsToRpc,
  purchasePaymentSchema,
  purchaseSchema,
  supplierSchema,
} from "@/lib/validation/purchases";

describe("Phase 4 validation", () => {
  it("accepts a complete supplier and rejects a missing name", () => {
    expect(
      supplierSchema.safeParse({ name: "Square Pharmaceuticals" }).success,
    ).toBe(true);
    expect(supplierSchema.safeParse({ name: "  " }).success).toBe(false);
  });

  it("accepts a purchase with items and rejects an empty item list", () => {
    const item = {
      medicineId: "11111111-1111-4111-8111-111111111111",
      batchNo: "B-201",
      expiryDate: "2027-12-31",
      quantity: 10,
      purchasePrice: "100.50",
      sellingPrice: 120,
    };
    const base = {
      supplierId: "22222222-2222-4222-8222-222222222222",
      branchId: "33333333-3333-4333-8333-333333333333",
      invoiceNo: "INV-001",
      items: [item],
    };
    expect(purchaseSchema.safeParse(base).success).toBe(true);
    expect(purchaseSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(
      purchaseSchema.safeParse({
        ...base,
        items: [{ ...item, quantity: 0 }],
      }).success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({
        ...base,
        items: [{ ...item, purchasePrice: "10.999" }],
      }).success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({
        ...base,
        items: [{ ...item, expiryDate: "31/12/2027" }],
      }).success,
    ).toBe(false);
  });

  it("accepts purchase payments and rejects bad methods and amounts", () => {
    const base = {
      purchaseId: "44444444-4444-4444-8444-444444444444",
      method: "bkash",
      amount: "500.25",
    };
    expect(purchasePaymentSchema.safeParse(base).success).toBe(true);
    expect(
      purchasePaymentSchema.safeParse({ ...base, method: "cheque" }).success,
    ).toBe(false);
    expect(
      purchasePaymentSchema.safeParse({ ...base, amount: 0 }).success,
    ).toBe(false);
    expect(
      purchasePaymentSchema.safeParse({ ...base, amount: -50 }).success,
    ).toBe(false);
  });

  it("computes line totals to two decimals", () => {
    expect(lineTotal(10, 100.5)).toBe(1005);
    expect(lineTotal(3, 33.33)).toBe(99.99);
  });

  it("maps purchase items to the snake_case keys the create_purchase_draft RPC reads", () => {
    expect(
      purchaseItemsToRpc([
        {
          medicineId: "11111111-1111-4111-8111-111111111111",
          batchNo: "B-201",
          expiryDate: "2027-12-31",
          quantity: 10,
          purchasePrice: 100.5,
          sellingPrice: 120,
        },
      ]),
    ).toEqual([
      {
        medicine_id: "11111111-1111-4111-8111-111111111111",
        batch_no: "B-201",
        expiry_date: "2027-12-31",
        quantity: 10,
        purchase_price: 100.5,
        selling_price: 120,
      },
    ]);
  });

  it("accepts a single purchase item on its own", () => {
    expect(
      purchaseItemSchema.safeParse({
        medicineId: "11111111-1111-4111-8111-111111111111",
        batchNo: "B-1",
        expiryDate: "2027-01-01",
        quantity: 5,
        purchasePrice: 10,
        sellingPrice: 12,
      }).success,
    ).toBe(true);
  });

  it("accepts an optional invoice total, blank meaning not entered", () => {
    const item = {
      medicineId: "11111111-1111-4111-8111-111111111111",
      batchNo: "B-201",
      expiryDate: "2027-12-31",
      quantity: 10,
      purchasePrice: "100.50",
      sellingPrice: 120,
    };
    const base = {
      supplierId: "22222222-2222-4222-8222-222222222222",
      branchId: "33333333-3333-4333-8333-333333333333",
      invoiceNo: "INV-001",
      items: [item],
    };
    // Old purchases had no invoice total; new ones may leave it blank.
    expect(purchaseSchema.safeParse(base).success).toBe(true);
    const blank = purchaseSchema.safeParse({
      ...base,
      invoiceTotal: "",
    });
    expect(blank.success).toBe(true);
    if (blank.success) {
      expect(blank.data.invoiceTotal).toBe(null);
    }
    const filled = purchaseSchema.safeParse({
      ...base,
      invoiceTotal: "1005.00",
    });
    expect(filled.success).toBe(true);
    if (filled.success) {
      expect(filled.data.invoiceTotal).toBe(1005);
    }
    expect(
      purchaseSchema.safeParse({ ...base, invoiceTotal: -50 }).success,
    ).toBe(false);
    expect(
      purchaseSchema.safeParse({ ...base, invoiceTotal: "10.999" }).success,
    ).toBe(false);
  });
});
