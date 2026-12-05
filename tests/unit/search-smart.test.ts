import { describe, expect, it } from "vitest";
import {
  medicineMatchesQuery,
  medicineSearchRank,
  normalizeSearchText,
  tokenizeSearchQuery,
} from "@/lib/search";

const NAPA = {
  brand: "Napa",
  generic: "Paracetamol",
  strength: "500 mg",
  dosageForm: "Tablet",
  manufacturer: "Beximco Pharmaceuticals Ltd.",
  barcode: null,
};

const fields = (m: typeof NAPA) => [
  m.brand,
  m.generic,
  m.strength,
  m.dosageForm,
  m.manufacturer,
  m.barcode,
];

describe("smart medicine search", () => {
  it("normalizes case, spaces and punctuation away", () => {
    expect(normalizeSearchText("500 mg")).toBe("500mg");
    expect(normalizeSearchText("Napa-Extra")).toBe("napaextra");
    expect(normalizeSearchText(null)).toBe("");
  });

  it("tokenizes a typed query into words", () => {
    expect(tokenizeSearchQuery("napa 500")).toEqual(["napa", "500"]);
    expect(tokenizeSearchQuery("Paracetamol 500mg")).toEqual([
      "paracetamol",
      "500mg",
    ]);
    expect(tokenizeSearchQuery("  ")).toEqual([]);
  });

  it("matches a plain brand name", () => {
    expect(medicineMatchesQuery(fields(NAPA), "napa")).toBe(true);
    expect(medicineMatchesQuery(fields(NAPA), "NAPA")).toBe(true);
    expect(medicineMatchesQuery(fields(NAPA), "nap")).toBe(true);
  });

  it("matches brand + strength the way people type it", () => {
    expect(medicineMatchesQuery(fields(NAPA), "napa 500")).toBe(true);
    expect(medicineMatchesQuery(fields(NAPA), "paracetamol 500mg")).toBe(
      true,
    );
    expect(medicineMatchesQuery(fields(NAPA), "500 mg tablet")).toBe(true);
  });

  it("matches a word from any field (generic, manufacturer)", () => {
    expect(medicineMatchesQuery(fields(NAPA), "beximco")).toBe(true);
    expect(medicineMatchesQuery(fields(NAPA), "paracetamol")).toBe(true);
  });

  it("requires EVERY word to appear somewhere", () => {
    expect(medicineMatchesQuery(fields(NAPA), "napa 250")).toBe(false);
    expect(medicineMatchesQuery(fields(NAPA), "napa syrup")).toBe(false);
    expect(medicineMatchesQuery(fields(NAPA), "amoxicillin")).toBe(false);
  });

  it("an empty query matches everything", () => {
    expect(medicineMatchesQuery(fields(NAPA), "")).toBe(true);
    expect(medicineMatchesQuery(fields(NAPA), "   ")).toBe(true);
  });
});

describe("search relevance ranking (2026-12-01)", () => {
  it("ranks the exact brand first, then brand-starts-with", () => {
    expect(medicineSearchRank("Napa", "Paracetamol", "napa")).toBe(0);
    expect(medicineSearchRank("Napa 500", "Paracetamol", "napa")).toBe(1);
    expect(medicineSearchRank("Napa EXTRA", "Paracetamol", "napa")).toBe(1);
  });

  it("ranks a brand containing the query below the real thing", () => {
    // "napa" sits inside these words — they match, but must come last.
    expect(medicineSearchRank("Anapain", "Vitex Negundo", "napa")).toBe(3);
    expect(medicineSearchRank("Bonapart", "Meropenem", "napa")).toBe(3);
    expect(
      medicineSearchRank("Bio Easylax", "Ispaghula Husk + Sona pata", "napa"),
    ).toBe(4);
  });

  it("ranks a brand starting with the query above one merely containing it", () => {
    expect(medicineSearchRank("Amoxicillin", "Amoxicillin", "amo")).toBe(1);
    expect(medicineSearchRank("Paracetamol", "Paracetamol", "amo")).toBe(3);
  });

  it("ranks a whole-word brand match above a substring one", () => {
    expect(medicineSearchRank("X Napa 500", "Paracetamol", "napa 500")).toBe(
      2,
    );
    expect(medicineSearchRank("Anapain", "Vitex Negundo", "napa 500")).toBe(
      5,
    );
  });

  it("ignores spaces when comparing, so 500mg matches 500 mg", () => {
    expect(
      medicineSearchRank("Paracetamol 500 mg", "Paracetamol", "paracetamol 500mg"),
    ).toBe(0);
  });

  it("a single letter still matches, brand-starts-with first", () => {
    // Typing one letter brings that letter's medicines forward:
    // "n" matches Napa (starts with n) and Anapain (contains n).
    expect(medicineMatchesQuery(fields(NAPA), "n")).toBe(true);
    expect(medicineSearchRank("Napa", "Paracetamol", "n")).toBe(1);
    expect(medicineSearchRank("Anapain", "Vitex Negundo", "n")).toBe(3);
    // Half a name is enough: "nap" matches Napa.
    expect(medicineMatchesQuery(fields(NAPA), "nap")).toBe(true);
    expect(medicineSearchRank("Napa", "Paracetamol", "nap")).toBe(1);
  });
});
