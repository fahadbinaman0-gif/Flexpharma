import { describe, expect, it } from "vitest";
import {
  belowCostTotalLoss,
  findBelowCostLines,
  type BelowCostLineInput,
} from "@/lib/below-cost";

function line(
  overrides: Partial<BelowCostLineInput> & { id: string },
): BelowCostLineInput {
  return {
    quantity: 10,
    unitPrice: 5,
    purchasePrice: 4,
    ...overrides,
  };
}

describe("findBelowCostLines", () => {
  it("flags a line sold below its batch purchase price, with the loss", () => {
    const [flagged] = findBelowCostLines(
      [line({ id: "m1", quantity: 10, unitPrice: 5, purchasePrice: 6 })],
      0,
    );
    expect(flagged).toBeDefined();
    expect(flagged.effectiveUnitPrice).toBe(5);
    expect(flagged.loss).toBe(10);
  });

  it("does not flag a line sold exactly at cost", () => {
    expect(
      findBelowCostLines(
        [line({ id: "m1", quantity: 10, unitPrice: 6, purchasePrice: 6 })],
        0,
      ),
    ).toEqual([]);
  });

  it("does not flag a line sold above cost", () => {
    expect(
      findBelowCostLines(
        [line({ id: "m1", quantity: 10, unitPrice: 7, purchasePrice: 6 })],
        0,
      ),
    ).toEqual([]);
  });

  it("never warns when the batch has no purchase price recorded", () => {
    // null: the price was never stored. 0: the database default when
    // no price was entered — unknown cost, never a false alarm.
    expect(
      findBelowCostLines(
        [line({ id: "m1", unitPrice: 1, purchasePrice: null })],
        0,
      ),
    ).toEqual([]);
    expect(
      findBelowCostLines(
        [line({ id: "m1", unitPrice: 1, purchasePrice: 0 })],
        0,
      ),
    ).toEqual([]);
  });

  it("flags only the below-cost lines of a multi-line sale", () => {
    const flagged = findBelowCostLines(
      [
        line({ id: "m1", unitPrice: 5, purchasePrice: 6 }),
        line({ id: "m2", unitPrice: 9, purchasePrice: 6 }),
      ],
      0,
    );
    expect(flagged.map((entry) => entry.id)).toEqual(["m1"]);
  });

  it("compares the price after the sale discount, not the shelf price", () => {
    // 10 × ৳5 = ৳50, cost 10 × ৳4.50 = ৳45: at full price this
    // line is fine, but a ৳10 discount takes the kept price to
    // ৳4.00 a unit — below the ৳4.50 the batch cost.
    const flagged = findBelowCostLines(
      [line({ id: "m1", quantity: 10, unitPrice: 5, purchasePrice: 4.5 })],
      10,
    );
    expect(flagged).toHaveLength(1);
    expect(flagged[0].effectiveUnitPrice).toBe(4);
    expect(flagged[0].loss).toBe(5);
  });

  it("does not flag a line the discount leaves at or above cost", () => {
    // 10 × ৳5 = ৳50, cost ৳40: a ৳5 discount keeps ৳4.50 a unit.
    expect(
      findBelowCostLines(
        [line({ id: "m1", quantity: 10, unitPrice: 5, purchasePrice: 4 })],
        5,
      ),
    ).toEqual([]);
  });

  it("shares the sale discount across lines by subtotal", () => {
    // ৳400 line + ৳100 line, ৳100 discount: the big line keeps
    // ৳320 (৳80 off), the small line keeps ৳80 (৳20 off). The
    // small line's kept price is ৳8 a unit against a ৳8.50 cost.
    const flagged = findBelowCostLines(
      [
        line({ id: "m1", quantity: 10, unitPrice: 40, purchasePrice: 30 }),
        line({ id: "m2", quantity: 10, unitPrice: 10, purchasePrice: 8.5 }),
      ],
      100,
    );
    expect(flagged.map((entry) => entry.id)).toEqual(["m2"]);
    expect(flagged[0].effectiveUnitPrice).toBe(8);
    expect(flagged[0].loss).toBe(5);
  });

  it("clamps a discount above the subtotal instead of flipping the sign", () => {
    expect(
      findBelowCostLines(
        [line({ id: "m1", quantity: 10, unitPrice: 5, purchasePrice: 4 })],
        999,
      ),
    ).toHaveLength(1);
  });
});

describe("belowCostTotalLoss", () => {
  it("sums the flagged lines' losses", () => {
    const flagged = findBelowCostLines(
      [
        line({ id: "m1", quantity: 10, unitPrice: 5, purchasePrice: 6 }),
        line({ id: "m2", quantity: 2, unitPrice: 3, purchasePrice: 4 }),
      ],
      0,
    );
    expect(belowCostTotalLoss(flagged)).toBe(12);
    expect(belowCostTotalLoss([])).toBe(0);
  });
});
