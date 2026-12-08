import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Per-unit price labels (user, 2026-12-08): the Add-stock price
 * fields only said "Purchase price (৳)" / "Selling price (৳)", so
 * it was unclear whether the price was per tablet or per strip.
 * The price is one single unit — one tablet, capsule, sachet or
 * bottle — so the labels say "/ unit" (his pick over "per piece").
 */
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("Per-unit price labels", () => {
  it("both price labels say per unit, in English and Bangla", () => {
    expect(dictionary).toContain(
      'purchasePrice: "Purchase price (৳ / unit)"',
    );
    expect(dictionary).toContain(
      'sellingPrice: "Selling price (৳ / unit)"',
    );
    expect(dictionary).toContain('purchasePrice: "ক্রয়মূল্য (৳ / ইউনিট)"');
    expect(dictionary).toContain('sellingPrice: "বিক্রয়মূল্য (৳ / ইউনিট)"');
  });
});
