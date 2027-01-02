import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DISCOUNT_PERCENT_CHIPS,
  percentDiscountAmount,
} from "../../src/lib/pos-discount";

const src = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);
const dict = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("POS percent discount (owner ask 2026-12-31)", () => {
  it("chips are 5/7/10 and amount auto-calculates from subtotal", () => {
    expect([...DISCOUNT_PERCENT_CHIPS]).toEqual([5, 7, 10]);
    expect(percentDiscountAmount(1230, 5)).toBe(61.5);
    expect(percentDiscountAmount(1230, 7)).toBe(86.1);
    expect(percentDiscountAmount(1230, 10)).toBe(123);
    expect(percentDiscountAmount(999, 12.5)).toBe(124.88);
    expect(percentDiscountAmount(0, 10)).toBe(0);
    expect(percentDiscountAmount(500, 150)).toBe(500);
    expect(percentDiscountAmount(500, -5)).toBe(0);
  });
  it("taka discount stays, percent fills it and follows cart changes", () => {
    expect(src).toContain("DISCOUNT_PERCENT_CHIPS.map");
    expect(src).toContain("t.pos.customPercent");
    expect(src).toContain('register("discount"');
    expect(src).toContain("percentDiscountAmount(subtotal, discountPercent)");
    expect(src).toContain("t.pos.percentDiscountHint");
  });
  it("keys EN+BN", () => {
    for (const key of ["customPercent", "percentDiscountHint"]) {
      expect(dict.split(key).length).toBeGreaterThan(2);
    }
  });
});
