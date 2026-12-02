import { describe, expect, it } from "vitest";
import {
  purchaseReturnItemsToRpc,
  purchaseReturnSchema,
  returnConditionSchema,
  saleReturnItemsToRpc,
  saleReturnSchema,
} from "@/lib/validation/returns";

describe("Phase 14 return validation", () => {
  it("accepts a sale return with items and a condition", () => {
    expect(
      saleReturnSchema.safeParse({
        saleId: "11111111-1111-4111-8111-111111111111",
        items: [
          {
            saleItemId: "22222222-2222-4222-8222-222222222222",
            quantity: 2,
          },
        ],
        condition: "good",
      }).success,
    ).toBe(true);
    expect(
      saleReturnSchema.safeParse({
        saleId: "11111111-1111-4111-8111-111111111111",
        items: [
          {
            saleItemId: "22222222-2222-4222-8222-222222222222",
            quantity: 1,
          },
        ],
        condition: "damaged",
      }).success,
    ).toBe(true);
  });

  it("rejects a sale return with no items, a zero quantity, or a bad condition", () => {
    const base = {
      saleId: "11111111-1111-4111-8111-111111111111",
      condition: "good",
    } as const;
    expect(saleReturnSchema.safeParse({ ...base, items: [] }).success).toBe(
      false,
    );
    expect(
      saleReturnSchema.safeParse({
        ...base,
        items: [
          {
            saleItemId: "22222222-2222-4222-8222-222222222222",
            quantity: 0,
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      saleReturnSchema.safeParse({
        ...base,
        items: [
          {
            saleItemId: "22222222-2222-4222-8222-222222222222",
            quantity: 1.5,
          },
        ],
      }).success,
    ).toBe(false);
    expect(returnConditionSchema.safeParse("lost").success).toBe(false);
  });

  it("accepts a purchase return with items", () => {
    expect(
      purchaseReturnSchema.safeParse({
        purchaseId: "11111111-1111-4111-8111-111111111111",
        items: [
          {
            purchaseItemId: "22222222-2222-4222-8222-222222222222",
            quantity: 3,
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      purchaseReturnSchema.safeParse({
        purchaseId: "11111111-1111-4111-8111-111111111111",
        items: [],
      }).success,
    ).toBe(false);
  });

  it("maps return items to the snake_case shape the RPCs read", () => {
    expect(
      saleReturnItemsToRpc([
        {
          saleItemId: "22222222-2222-4222-8222-222222222222",
          quantity: 2,
        },
      ]),
    ).toEqual([
      {
        sale_item_id: "22222222-2222-4222-8222-222222222222",
        quantity: 2,
      },
    ]);
    expect(
      purchaseReturnItemsToRpc([
        {
          purchaseItemId: "22222222-2222-4222-8222-222222222222",
          quantity: 3,
        },
      ]),
    ).toEqual([
      {
        purchase_item_id: "22222222-2222-4222-8222-222222222222",
        quantity: 3,
      },
    ]);
  });
});
