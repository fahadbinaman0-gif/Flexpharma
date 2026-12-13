import { describe, expect, it } from "vitest";
import {
  acceptScannedBarcode,
  barcodeKey,
  barcodesMatch,
  eanCheckDigitValid,
  isPlausibleBarcode,
  normalizeBarcode,
} from "@/lib/barcode";

describe("normalizeBarcode", () => {
  it("trims and removes spaces and hyphens", () => {
    expect(normalizeBarcode("  8901 234-567890 ")).toBe("8901234567890");
  });
});

describe("barcodesMatch", () => {
  it("matches identical EAN-13 codes", () => {
    expect(barcodesMatch("8901234567890", "8901234567890")).toBe(true);
  });

  it("treats UPC-A and its EAN-13 form as the same box", () => {
    expect(barcodesMatch("012345678905", "0012345678905")).toBe(true);
    expect(barcodesMatch("0012345678905", "12345678905")).toBe(true);
  });

  it("does not match different codes", () => {
    expect(barcodesMatch("8901234567890", "8901234567891")).toBe(false);
  });

  it("matches Code 128 case-insensitively", () => {
    expect(barcodesMatch("abc12345", "ABC12345")).toBe(true);
  });

  it("empty barcodes never match", () => {
    expect(barcodesMatch("", "")).toBe(false);
    expect(barcodesMatch(null, "8901234567890")).toBe(false);
    expect(barcodesMatch("8901234567890", undefined)).toBe(false);
  });
});

describe("barcodeKey", () => {
  it("strips leading zeros from digit codes only", () => {
    expect(barcodeKey("000123")).toBe("123");
    expect(barcodeKey("0A123")).toBe("0A123");
    expect(barcodeKey(null)).toBe("");
  });
});

describe("eanCheckDigitValid", () => {
  it("accepts a real EAN-13 check digit", () => {
    // 4006381333931 is the classic valid EAN-13 example.
    expect(eanCheckDigitValid("4006381333931")).toBe(true);
    expect(eanCheckDigitValid("4006381333932")).toBe(false);
  });

  it("accepts a real UPC-A check digit", () => {
    expect(eanCheckDigitValid("036000291452")).toBe(true);
    expect(eanCheckDigitValid("036000291453")).toBe(false);
  });

  it("accepts a real EAN-8 check digit", () => {
    expect(eanCheckDigitValid("96385074")).toBe(true);
    expect(eanCheckDigitValid("96385075")).toBe(false);
  });

  it("returns null for other shapes", () => {
    expect(eanCheckDigitValid("ABC12345")).toBeNull();
    expect(eanCheckDigitValid("123456789")).toBeNull();
  });
});

describe("isPlausibleBarcode / acceptScannedBarcode", () => {
  it("rejects empty and too-short reads", () => {
    expect(isPlausibleBarcode("")).toBe(false);
    expect(acceptScannedBarcode("123")).toBeNull();
    expect(acceptScannedBarcode("   ")).toBeNull();
  });

  it("rejects an EAN-13 misread with a bad check digit", () => {
    expect(acceptScannedBarcode("4006381333932")).toBeNull();
  });

  it("accepts and normalizes a good scan", () => {
    expect(acceptScannedBarcode(" 4006381333931 ")).toBe("4006381333931");
    expect(acceptScannedBarcode("ABC-12345")).toBe("ABC12345");
  });
});
