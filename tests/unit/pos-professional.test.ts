import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
const src = readFileSync(path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"), "utf8");
const dict = readFileSync(path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"), "utf8");
describe("POS professional (owner 2026-12-19)", () => {
  it("cart header count, empty state, sticky complete bar", () => {
    expect(src).toContain("t.pos.cartCount");
    expect(src).toContain("t.pos.cartEmptyHint");
    expect(src).toContain("sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))]");
    expect(src).toContain("t.pos.paymentTitle");
  });
  it("behaviour hooks unchanged", () => {
    for (const hook of ["addMedicine", "changeQty", "pickMethod", "switchCustomerMode", "onBarcodeScanned", "enqueueSale"]) {
      expect(src).toContain(hook);
    }
  });
  it("new keys EN+BN", () => {
    for (const key of ["cartCount", "cartEmptyHint", "paymentTitle"]) {
      expect(dict.split(key).length).toBeGreaterThan(2);
    }
  });
});
