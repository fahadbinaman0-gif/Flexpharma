import { describe, expect, it } from "vitest";
import {
  paymentMethodSchema,
  saleItemSchema,
  saleItemsToRpc,
  saleLineTotal,
  saleSchema,
} from "@/lib/validation/sales";

describe("Phase 5 validation", () => {
  it("accepts a sale with items and rejects an empty item list", () => {
    const base = {
      branchId: "33333333-3333-4333-8333-333333333333",
      items: [
        { medicineId: "11111111-1111-4111-8111-111111111111", quantity: 2 },
      ],
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 60,
    };
    expect(saleSchema.safeParse(base).success).toBe(true);
    expect(saleSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(
      saleSchema.safeParse({
        ...base,
        items: [{ medicineId: "11111111-1111-4111-8111-111111111111", quantity: 0 }],
      }).success,
    ).toBe(false);
    expect(
      saleSchema.safeParse({ ...base, discount: "10.999" }).success,
    ).toBe(false);
    expect(
      saleSchema.safeParse({ ...base, discount: -5 }).success,
    ).toBe(false);
  });

  it("accepts all five payment methods and rejects anything else", () => {
    for (const method of ["cash", "bkash", "nagad", "card", "other"]) {
      expect(paymentMethodSchema.safeParse(method).success).toBe(true);
    }
    expect(paymentMethodSchema.safeParse("cheque").success).toBe(false);
    expect(paymentMethodSchema.safeParse("credit").success).toBe(false);
  });

  it("accepts a single sale item on its own", () => {
    expect(
      saleItemSchema.safeParse({
        medicineId: "11111111-1111-4111-8111-111111111111",
        quantity: 5,
      }).success,
    ).toBe(true);
    expect(
      saleItemSchema.safeParse({
        medicineId: "not-a-uuid",
        quantity: 5,
      }).success,
    ).toBe(false);
  });

  it("computes line totals to two decimals", () => {
    expect(saleLineTotal(2, 30)).toBe(60);
    expect(saleLineTotal(3, 33.33)).toBe(99.99);
  });

  it("maps sale items to the snake_case keys the create_sale RPC reads", () => {
    expect(
      saleItemsToRpc([
        {
          medicineId: "11111111-1111-4111-8111-111111111111",
          quantity: 2,
        },
      ]),
    ).toEqual([
      {
        medicine_id: "11111111-1111-4111-8111-111111111111",
        quantity: 2,
      },
    ]);
  });
});
