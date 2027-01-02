import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
const src = readFileSync(path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"), "utf8");
const dict = readFileSync(path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"), "utf8");
describe("POS checkout summary (owner reference 2026-12-31)", () => {
  it("dashed summary rows and payable total", () => {
    expect(src).toContain("t.pos.checkoutSummary");
    expect(src).toContain("border-dashed");
    expect(src).toContain("t.pos.payableTotal");
    expect(src).toContain("t.pos.discountSaved");
  });
  it("sticky bar keeps count, payable and complete action", () => {
    expect(src).toContain("sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))]");
    expect(src).toContain("t.pos.cartCount");
    expect(src).toContain("disabled={isPending || !canComplete}");
  });
  it("keys EN+BN, no reference commerce features", () => {
    for (const key of ["checkoutSummary", "payableTotal", "discountSaved"]) {
      expect(dict.split(key).length).toBeGreaterThan(2);
    }
    expect(src).not.toContain("Gift Voucher");
    expect(src).not.toContain("Promo Code");
    expect(src).not.toContain("Redeem Points");
  });
});
