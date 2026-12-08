import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Short data credit (user, 2026-12-08): the catalog footer credit
 * is "DGDA registered · Data: BDMedData, CC BY 4.0" — the author
 * and year were dropped at his request. The dataset and licence
 * stay: CC BY 4.0 requires the BDMedData credit, so the line must
 * never shrink to just "DGDA (2025)" — the data is BDMedData's,
 * not DGDA's.
 */
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("Short data credit", () => {
  it("credits BDMedData under CC BY 4.0, in English and Bangla", () => {
    expect(dictionary).toContain(
      '"DGDA registered · Data: BDMedData, CC BY 4.0"',
    );
    expect(dictionary).toContain(
      '"DGDA নিবন্ধিত · তথ্য: BDMedData, CC BY 4.0"',
    );
  });

  it("does not carry the author and year in the shown credit", () => {
    expect(dictionary).not.toContain("Shakib Absar et al., 2025");
    expect(dictionary).not.toContain("শাকিব আবসার ও অন্যান্য, ২০২৫");
  });
});
