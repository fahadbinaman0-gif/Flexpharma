import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatMonthYearBD } from "@/lib/dates";

const src = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);
const dict = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("POS compact rows (owner 2026-12-19)", () => {
  it("short expiry format", () => {
    expect(formatMonthYearBD("2028-08-09")).toBe("Aug 2028");
    expect(formatMonthYearBD("2030-07-05")).toBe("Jul 2030");
  });
  it("row: name truncate, stock/expiry/company subline, no batch in row", () => {
    expect(src).toContain("expLine(entry)");
    expect(src).toContain("entry.medicine.manufacturer");
    // batchLine remains only for cart detail
    expect(src.split("batchLine(entry)").length).toBe(3);
    expect(src).toContain("min-h-[64px]");
    expect(src).toContain("entry.medicine.generic_name");
    expect(src).toContain("rowText(");
  });
  it("expLine key EN+BN", () => {
    expect(dict.split("expLine").length).toBeGreaterThan(2);
  });
});
