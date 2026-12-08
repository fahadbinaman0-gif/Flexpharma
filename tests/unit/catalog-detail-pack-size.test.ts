import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Catalog detail, Patient Aid style (user, 2026-12-08): the detail
 * page shows the pack size next to the unit price — the video's
 * "প্যাক সাইজ & প্রতি পিসের দাম" — and an "Other brands" button
 * to the generic's brand list. The catalog price is one single
 * unit, so its label says "Unit price", not "Retail price".
 */
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);
const detailPage = readFileSync(
  path.resolve(
    __dirname,
    "../../src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
  ),
  "utf8",
);

describe("Catalog detail pack size and other brands", () => {
  it("labels the catalog price as a unit price, in English and Bangla", () => {
    expect(dictionary).toContain('retailPrice: "Unit price (reference)"');
    expect(dictionary).toContain('retailPrice: "ইউনিট মূল্য (তথ্য)"');
    expect(dictionary).not.toContain("Retail price (reference)");
    expect(dictionary).not.toContain("খুচরা মূল্য (তথ্য)");
  });

  it("has the Other brands label, in English and Bangla", () => {
    expect(dictionary).toContain('otherBrands: "Other brands"');
    expect(dictionary).toContain('otherBrands: "অন্যান্য ব্র্যান্ড"');
  });

  it("shows the pack size from the pharmacy's own medicine row", () => {
    // The shared catalog has no pack-size column (BDMedData ships
    // none), so the size comes from the pharmacy's own copy of the
    // medicine when it has been added, "—" otherwise.
    expect(detailPage).toContain("findCatalogMedicineId");
    expect(detailPage).toContain("getMedicine");
    expect(detailPage).toContain("ownMedicine?.pack_size");
    expect(detailPage).not.toContain("entry.pack_size");
  });

  it("links to the generic's brand list when the entry has a generic", () => {
    expect(detailPage).toContain("t.catalog.otherBrands");
    expect(detailPage).toContain("/directory/generics/");
    expect(detailPage).toContain("entry.generic_name");
  });
});
