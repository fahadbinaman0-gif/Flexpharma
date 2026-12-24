import { describe, expect, it } from "vitest";
import { formatBDT, formatBDTNumber } from "@/lib/money";

describe("formatBDT", () => {
  it("formats in English with the taka symbol", () => {
    expect(formatBDT(1250, "en")).toBe("৳1,250.00");
    expect(formatBDT(0, "en")).toBe("৳0.00");
  });

  it("accepts a decimal string (no float round-trip required)", () => {
    expect(formatBDT("1250.50", "en")).toBe("৳1,250.50");
  });

  it("formats with Bengali digits for bn locale", () => {
    expect(formatBDT(1250, "bn")).toContain("১,২৫০");
    expect(formatBDT(1250, "bn")).toContain("৳");
  });

  it("treats non-finite input as zero instead of throwing", () => {
    expect(formatBDT(Number.NaN, "en")).toBe("৳0.00");
  });
});

describe("formatBDTNumber", () => {
  it("whole taka has no .00 — plan prices read 499, not 499.00", () => {
    expect(formatBDTNumber(499, "en")).toBe("499");
    expect(formatBDTNumber(1999, "en")).toBe("1,999");
    expect(formatBDTNumber(1250, "en")).toBe("1,250");
  });

  it("paisa amounts keep both decimals", () => {
    expect(formatBDTNumber(222.1, "en")).toBe("222.10");
    expect(formatBDTNumber("12.50", "en")).toBe("12.50");
  });
});
