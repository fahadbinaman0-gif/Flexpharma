import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  adjustmentSchema,
  batchSchema,
  expiryBucket,
  expiryLastDayOfMonth,
  expiryPick,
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

  it("month/year expiry stores the last day of the month", () => {
    // Dec 2028 (31 days), Feb 2028 (leap year, 29 days),
    // Feb 2027 (28 days) — and the stored value still passes the
    // batch schema, which is what the server action receives.
    expect(expiryLastDayOfMonth(2028, 12)).toBe("2028-12-31");
    expect(expiryLastDayOfMonth(2028, 2)).toBe("2028-02-29");
    expect(expiryLastDayOfMonth(2027, 2)).toBe("2027-02-28");
    expect(expiryLastDayOfMonth(2027, 6)).toBe("2027-06-30");
    const base = {
      medicineId: "11111111-1111-4111-8111-111111111111",
      branchId: "22222222-2222-4222-8222-222222222222",
      batchNo: "B-101",
      expiryDate: expiryLastDayOfMonth(2028, 12),
      purchasePrice: "25.50",
      sellingPrice: 30,
      quantity: 100,
    };
    expect(batchSchema.safeParse(base).success).toBe(true);
  });

  it("keeps a half-picked expiry visible and emits the last day when complete", () => {
    // Month picked, year not yet: the dropdown keeps December, but
    // the form value stays blank — deriving the dropdowns from the
    // value alone snapped the first pick back to "—" (live bug,
    // 2026-12-03: the first month/year picker shipped broken).
    const half = expiryPick({ month: "", year: "" }, { month: "12" });
    expect(half.parts).toEqual({ month: "12", year: "" });
    expect(half.value).toBe("");
    expect(expiryPick(half.parts, { year: "2028" }).value).toBe("2028-12-31");
    expect(expiryPick({ month: "", year: "" }, { year: "2027" }).parts).toEqual(
      { month: "", year: "2027" },
    );
  });

  it("batch and purchase forms pick expiry by month + year, not a native date input", () => {
    // The native picker showed US mm/dd/yyyy, covered the submit
    // button, needed ~24 taps for a 2-year jump and garbled typed
    // dates (verified live 2026-12-03). Both expiry fields must use
    // the month/year dropdowns instead.
    const batchForm = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/inventory/batch-form.tsx",
      ),
      "utf8",
    );
    const purchaseForm = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/purchases/purchase-form.tsx",
      ),
      "utf8",
    );
    for (const source of [batchForm, purchaseForm]) {
      expect(source).toContain("ExpiryMonthYearField");
      expect(source).not.toContain('type="date"');
    }
  });
});
