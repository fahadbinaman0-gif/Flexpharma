import { describe, expect, it } from "vitest";
import {
  expenseCategorySchema,
  expenseSchema,
} from "@/lib/validation/expenses";
import {
  expiryBucketSchema,
  monthStart,
  reportRangeSchema,
} from "@/lib/validation/reports";

const branchId = "33333333-3333-4333-8333-333333333333";

describe("Phase 6 validation", () => {
  it("accepts a complete expense and rejects a zero or negative amount", () => {
    const base = {
      branchId,
      category: "rent",
      amount: "5000",
      expenseDate: "2026-11-29",
      note: "November rent",
    };
    expect(expenseSchema.safeParse(base).success).toBe(true);
    expect(expenseSchema.safeParse({ ...base, amount: 0 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, amount: -100 }).success).toBe(
      false,
    );
  });

  it("rejects amounts with more than 2 decimal places", () => {
    expect(
      expenseSchema.safeParse({
        branchId,
        category: "utilities",
        amount: "100.555",
        expenseDate: "2026-11-29",
      }).success,
    ).toBe(false);
    expect(
      expenseSchema.safeParse({
        branchId,
        category: "utilities",
        amount: "100.55",
        expenseDate: "2026-11-29",
      }).success,
    ).toBe(true);
  });

  it("rejects an unknown category and accepts all seven known ones", () => {
    for (const category of expenseCategorySchema.options) {
      expect(
        expenseSchema.safeParse({
          branchId,
          category,
          amount: 100,
          expenseDate: "2026-11-29",
        }).success,
      ).toBe(true);
    }
    expect(
      expenseSchema.safeParse({
        branchId,
        category: "bribes",
        amount: 100,
        expenseDate: "2026-11-29",
      }).success,
    ).toBe(false);
  });

  it("accepts a valid date range and rejects a reversed one", () => {
    expect(
      reportRangeSchema.safeParse({ from: "2026-11-01", to: "2026-11-29" })
        .success,
    ).toBe(true);
    expect(
      reportRangeSchema.safeParse({ from: "2026-11-29", to: "2026-11-01" })
        .success,
    ).toBe(false);
    expect(
      reportRangeSchema.safeParse({ from: "29-11-2026", to: "2026-11-29" })
        .success,
    ).toBe(false);
  });

  it("accepts every expiry bucket and rejects unknown ones", () => {
    for (const bucket of ["all", "expired", "30", "60", "90", "ok"]) {
      expect(expiryBucketSchema.safeParse(bucket).success).toBe(true);
    }
    expect(expiryBucketSchema.safeParse("15").success).toBe(false);
  });

  it("monthStart returns the first day of the month", () => {
    expect(monthStart("2026-11-29")).toBe("2026-11-01");
    expect(monthStart("2026-01-15")).toBe("2026-01-01");
  });
});
