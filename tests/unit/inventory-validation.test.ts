import { describe, expect, it } from "vitest";
import {
  adjustmentSchema,
  batchSchema,
  expiryBucket,
  medicineSchema,
  sortFefo,
} from "@/lib/validation/inventory";

describe("Phase 3 validation", () => {
  it("accepts a complete medicine and rejects a missing brand name", () => {
    expect(
      medicineSchema.safeParse({ brandName: "Napa Extra", strength: "500mg" }).success,
    ).toBe(true);
    expect(medicineSchema.safeParse({ brandName: "  " }).success).toBe(false);
    expect(medicineSchema.safeParse({ brandName: "X" }).data?.genericName).toBeUndefined();
  });

  it("accepts valid batch details and rejects bad prices and quantities", () => {
    const base = {
      medicineId: "11111111-1111-4111-8111-111111111111",
      branchId: "22222222-2222-4222-8222-222222222222",
      batchNo: "B-101",
      expiryDate: "2027-06-30",
      purchasePrice: "25.50",
      sellingPrice: 30,
      quantity: 100,
    };
    expect(batchSchema.safeParse(base).success).toBe(true);
    expect(batchSchema.safeParse({ ...base, purchasePrice: -1 }).success).toBe(false);
    expect(batchSchema.safeParse({ ...base, sellingPrice: "10.999" }).success).toBe(false);
    expect(batchSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(batchSchema.safeParse({ ...base, quantity: 2.5 }).success).toBe(false);
    expect(batchSchema.safeParse({ ...base, expiryDate: "30/06/2027" }).success).toBe(false);
  });

  it("accepts manual adjustments and rejects sale/purchase types", () => {
    const base = {
      batchId: "33333333-3333-4333-8333-333333333333",
      type: "DAMAGE",
      quantity: 5,
    };
    expect(adjustmentSchema.safeParse(base).success).toBe(true);
    expect(
      adjustmentSchema.safeParse({ ...base, type: "SALE" }).success,
    ).toBe(false);
    expect(
      adjustmentSchema.safeParse({ ...base, type: "PURCHASE" }).success,
    ).toBe(false);
  });

  it("buckets expiry dates into expired / 30 / 60 / 90 / ok", () => {
    const today = new Date();
    const iso = (days: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };
    expect(expiryBucket(iso(-1))).toBe("expired");
    expect(expiryBucket(iso(10))).toBe("30");
    expect(expiryBucket(iso(45))).toBe("60");
    expect(expiryBucket(iso(80))).toBe("90");
    expect(expiryBucket(iso(200))).toBe("ok");
  });

  it("sorts FEFO earliest-expiry first and drops expired or empty batches", () => {
    const today = new Date().toISOString().slice(0, 10);
    const batches = [
      { batch_no: "LATE", expiry_date: "2027-12-01", quantity_on_hand: 10, created_at: "2026-01-01T00:00:00Z" },
      { batch_no: "EARLY", expiry_date: "2027-01-15", quantity_on_hand: 5, created_at: "2026-01-01T00:00:00Z" },
      { batch_no: "EMPTY", expiry_date: "2027-01-01", quantity_on_hand: 0, created_at: "2026-01-01T00:00:00Z" },
      { batch_no: "OLD", expiry_date: "2020-01-01", quantity_on_hand: 9, created_at: "2026-01-01T00:00:00Z" },
    ];
    const sorted = sortFefo(batches);
    expect(sorted.map((b) => b.batch_no)).toEqual(["EARLY", "LATE"]);
    expect(today).toBeTruthy();
  });
});
