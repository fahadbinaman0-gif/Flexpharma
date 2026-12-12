import { describe, expect, it } from "vitest";
import {
  canApplyStockTake,
  canStockTakeAction,
  lineVariance,
  planStockTakeApply,
  stockTakeMedicineLabel,
  summarizeStockTake,
  type StockTakeLine,
} from "@/lib/stock-take";
import { countedQtySchema, stockTakeSchema } from "@/lib/validation/stock-takes";

function line(overrides: Partial<StockTakeLine>): StockTakeLine {
  return {
    itemId: "item-1",
    batchId: "batch-1",
    medicineId: "med-1",
    systemQty: 100,
    countedQty: null,
    purchasePrice: null,
    ...overrides,
  };
}

describe("lineVariance", () => {
  it("is null until counted, then counted minus system", () => {
    expect(lineVariance(line({}))).toBeNull();
    expect(lineVariance(line({ countedQty: 90 }))).toBe(-10);
    expect(lineVariance(line({ countedQty: 100 }))).toBe(0);
    expect(lineVariance(line({ countedQty: 112 }))).toBe(12);
    expect(lineVariance(line({ countedQty: 0 }))).toBe(-100);
  });
});

describe("summarizeStockTake", () => {
  it("counts medicines, batches, variance, short and over", () => {
    const summary = summarizeStockTake([
      line({ itemId: "a", medicineId: "m1", systemQty: 100, countedQty: 90 }),
      line({ itemId: "b", medicineId: "m1", systemQty: 50, countedQty: 55 }),
      line({ itemId: "c", medicineId: "m2", systemQty: 20, countedQty: 20 }),
      line({ itemId: "d", medicineId: "m3", systemQty: 10, countedQty: null }),
    ]);
    expect(summary.medicinesCounted).toBe(2);
    expect(summary.batchesTotal).toBe(4);
    expect(summary.batchesCounted).toBe(3);
    expect(summary.batchesWithVariance).toBe(2);
    expect(summary.unitsShort).toBe(10);
    expect(summary.unitsOver).toBe(5);
    // No purchase prices (no cost.view) — no money figure at all.
    expect(summary.varianceValue).toBeNull();
  });

  it("values variance at purchase cost only when every counted line is priced", () => {
    const priced = summarizeStockTake([
      line({ systemQty: 100, countedQty: 90, purchasePrice: 1.2 }),
      line({
        itemId: "b",
        systemQty: 50,
        countedQty: 55,
        purchasePrice: 4,
      }),
    ]);
    // -10 x ৳1.20 + 5 x ৳4.00 = ৳8.00
    expect(priced.varianceValue).toBe(8);

    const partlyPriced = summarizeStockTake([
      line({ systemQty: 100, countedQty: 90, purchasePrice: 1.2 }),
      line({ itemId: "b", systemQty: 50, countedQty: 55 }),
    ]);
    expect(partlyPriced.varianceValue).toBeNull();
  });

  it("keeps paisa exact for fractional unit prices", () => {
    const summary = summarizeStockTake([
      line({ systemQty: 10, countedQty: 7, purchasePrice: 3.01 }),
    ]);
    expect(summary.varianceValue).toBe(-9.03);
  });

  it("empty count summarizes to zeros with no value", () => {
    const summary = summarizeStockTake([]);
    expect(summary.batchesCounted).toBe(0);
    expect(summary.varianceValue).toBeNull();
  });
});

describe("planStockTakeApply", () => {
  it("posts snapshot delta in both directions", () => {
    const decisions = planStockTakeApply(
      [
        line({ itemId: "a", batchId: "b1", systemQty: 100, countedQty: 90 }),
        line({ itemId: "b", batchId: "b2", systemQty: 50, countedQty: 55 }),
      ],
      new Map([
        ["b1", 100],
        ["b2", 50],
      ]),
    );
    expect(decisions[0]).toMatchObject({
      kind: "adjust",
      delta: -10,
      type: "ADJUSTMENT_OUT",
      quantity: 10,
      changedSinceCount: false,
    });
    expect(decisions[1]).toMatchObject({
      kind: "adjust",
      delta: 5,
      type: "ADJUSTMENT_IN",
      quantity: 5,
      changedSinceCount: false,
    });
  });

  it("keeps sales recorded during counting (snapshot delta, not counted-as-truth)", () => {
    // System 100, shelf 90, then 5 sold: system 95, shelf 85.
    // Posting -10 lands on 85; forcing to counted 90 would
    // resurrect the 5 sold units.
    const [decision] = planStockTakeApply(
      [line({ systemQty: 100, countedQty: 90 })],
      new Map([["batch-1", 95]]),
    );
    expect(decision).toMatchObject({
      kind: "adjust",
      delta: -10,
      changedSinceCount: true,
    });
  });

  it("skips when applying would go below zero (recount needed)", () => {
    // Counted 0 of 100, but 100 were sold meanwhile: current 0,
    // delta -100 would take stock to -100.
    const [decision] = planStockTakeApply(
      [line({ systemQty: 100, countedQty: 0 })],
      new Map([["batch-1", 0]]),
    );
    expect(decision).toMatchObject({
      kind: "skip",
      reason: "would-go-negative",
      changedSinceCount: true,
    });
  });

  it("skips uncounted, matching, and missing batches", () => {
    const decisions = planStockTakeApply(
      [
        line({ itemId: "a", batchId: "b1", countedQty: null }),
        line({ itemId: "b", batchId: "b2", systemQty: 10, countedQty: 10 }),
        line({ itemId: "c", batchId: "gone", systemQty: 10, countedQty: 4 }),
        line({ itemId: "d", batchId: null, systemQty: 10, countedQty: 4 }),
      ],
      new Map([
        ["b1", 100],
        ["b2", 10],
      ]),
    );
    expect(decisions.map((d) => (d.kind === "skip" ? d.reason : d.kind))).toEqual([
      "not-counted",
      "no-variance",
      "batch-missing",
      "batch-missing",
    ]);
  });
});

describe("session state machine and apply permission", () => {
  it("draft can count/apply/discard; completed is frozen", () => {
    for (const action of ["count", "apply", "discard"] as const) {
      expect(canStockTakeAction("draft", action)).toBe(true);
      expect(canStockTakeAction("completed", action)).toBe(false);
    }
  });

  it("only Owner/Manager apply (adjust_stock RPC rule)", () => {
    expect(canApplyStockTake("owner")).toBe(true);
    expect(canApplyStockTake("manager")).toBe(true);
    expect(canApplyStockTake("staff")).toBe(false);
    expect(canApplyStockTake(null)).toBe(false);
    expect(canApplyStockTake(undefined)).toBe(false);
  });
});

describe("labels and validation", () => {
  it("builds the medicine label snapshot", () => {
    expect(
      stockTakeMedicineLabel({
        brand_name: "Napa",
        strength: "500 mg",
        dosage_form: "Tablet",
      }),
    ).toBe("Napa 500 mg · Tablet");
    expect(
      stockTakeMedicineLabel({
        brand_name: "ORSaline-N",
        strength: null,
        dosage_form: null,
      }),
    ).toBe("ORSaline-N");
  });

  it("counted quantity must be a whole number, zero or more", () => {
    expect(countedQtySchema.parse(0)).toBe(0);
    expect(countedQtySchema.parse("42")).toBe(42);
    expect(() => countedQtySchema.parse(-1)).toThrow();
    expect(() => countedQtySchema.parse(1.5)).toThrow();
  });

  it("name and note are optional and trimmed to null", () => {
    expect(stockTakeSchema.parse({})).toEqual({
      name: undefined,
      note: undefined,
    });
    expect(stockTakeSchema.parse({ name: "  December count " }).name).toBe(
      "December count",
    );
    expect(stockTakeSchema.parse({ name: "   " }).name).toBeNull();
  });
});
