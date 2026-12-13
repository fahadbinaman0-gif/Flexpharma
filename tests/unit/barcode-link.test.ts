import { describe, expect, it } from "vitest";
import { looksLikeBarcode } from "@/lib/barcode";
import {
  pickCatalogLinkRows,
  searchBarcodeLinkCandidates,
  type CatalogLinkRow,
} from "@/lib/barcode-link";
import type { MedicineRow } from "@/lib/supabase/database.types";

describe("looksLikeBarcode", () => {
  it("accepts typed EAN/UPC codes", () => {
    expect(looksLikeBarcode("8940001283816")).toBe(true);
    expect(looksLikeBarcode("012345678905")).toBe(true);
    expect(looksLikeBarcode("96385074")).toBe(true);
    expect(looksLikeBarcode(" 8940 0012-83816 ")).toBe(true);
  });

  it("accepts Code 128 shapes with capitals and digits", () => {
    expect(looksLikeBarcode("ABC12345")).toBe(true);
  });

  it("rejects medicine names, even with numbers", () => {
    expect(looksLikeBarcode("napa")).toBe(false);
    expect(looksLikeBarcode("napa500")).toBe(false);
    expect(looksLikeBarcode("vitamin d3")).toBe(false);
    expect(looksLikeBarcode("seclo 20")).toBe(false);
    expect(looksLikeBarcode("500")).toBe(false);
    expect(looksLikeBarcode("")).toBe(false);
  });
});

function medicine(partial: Partial<MedicineRow>): MedicineRow {
  return {
    id: partial.id ?? "m1",
    organization_id: "org1",
    brand_name: partial.brand_name ?? "Napa",
    generic_name: partial.generic_name ?? "Paracetamol",
    strength: partial.strength ?? "500 mg",
    dosage_form: partial.dosage_form ?? "Tablet",
    manufacturer: partial.manufacturer ?? "Beximco",
    barcode: partial.barcode ?? null,
    pack_size: null,
    unit: null,
    min_stock: 10,
    data_source: "manual",
    last_verified_at: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  };
}

describe("searchBarcodeLinkCandidates", () => {
  const code = "8940001283816";
  const stocked = [
    {
      medicine: medicine({ id: "s1", brand_name: "Linamet" }),
      availableQty: 40,
    },
    {
      medicine: medicine({
        id: "s2",
        brand_name: "Linagliptin Plus",
        barcode: "1111111111111",
      }),
      availableQty: 12,
    },
  ];
  const outOfStock = [
    medicine({ id: "o1", brand_name: "Linamet XR" }),
    medicine({ id: "o2", brand_name: "Napa" }),
  ];

  it("returns nothing until the counter types a name", () => {
    expect(searchBarcodeLinkCandidates(stocked, outOfStock, code, "")).toEqual(
      [],
    );
    expect(
      searchBarcodeLinkCandidates(stocked, outOfStock, code, "  "),
    ).toEqual([]);
  });

  it("puts stocked medicines before zero-stock ones", () => {
    const found = searchBarcodeLinkCandidates(
      stocked,
      outOfStock,
      code,
      "linamet",
    );
    expect(found.map((c) => c.medicine.id)).toEqual(["s1", "o1"]);
    expect(found[0].availableQty).toBe(40);
    expect(found[1].availableQty).toBe(0);
  });

  it("flags a different saved barcode that linking would replace", () => {
    const found = searchBarcodeLinkCandidates(
      stocked,
      outOfStock,
      code,
      "linagliptin",
    );
    expect(found).toHaveLength(1);
    expect(found[0].hasDifferentBarcode).toBe(true);
  });

  it("leaves out a medicine that already carries this barcode", () => {
    const already = [
      { medicine: medicine({ id: "s3", barcode: code }), availableQty: 5 },
    ];
    expect(
      searchBarcodeLinkCandidates(already, [], code, "napa"),
    ).toEqual([]);
  });

  it("matches on generic name too, and respects the limit", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      medicine: medicine({ id: `s${i}`, brand_name: `Brand ${i}` }),
      availableQty: 1,
    }));
    const found = searchBarcodeLinkCandidates(many, [], code, "paracetamol");
    expect(found).toHaveLength(8);
  });
});

function catalogRow(partial: Partial<CatalogLinkRow>): CatalogLinkRow {
  return {
    id: partial.id ?? "c1",
    system: "allopathic",
    brand_name: partial.brand_name ?? "Alarid",
    generic_name: partial.generic_name ?? "Ketotifen",
    strength: partial.strength ?? "1 mg",
    dosage_form: partial.dosage_form ?? "Tablet",
    manufacturer: partial.manufacturer ?? "Square",
    retail_price: partial.retail_price ?? null,
    use_for: "Human",
    source_ref: null,
    created_at: "2026-12-01T00:00:00Z",
    added: partial.added ?? false,
  };
}

describe("pickCatalogLinkRows", () => {
  it("shows each catalogue medicine once, best-ranked first", () => {
    const rows = [
      catalogRow({ id: "c1" }),
      // Same medicine under another catalogue id (case/spacing
      // differences in the source data do not make it a new row).
      catalogRow({ id: "c2", brand_name: " alarid ", manufacturer: "SQUARE" }),
      catalogRow({ id: "c3", strength: "1 mg/5 ml", dosage_form: "Syrup" }),
    ];
    expect(pickCatalogLinkRows(rows).map((row) => row.id)).toEqual([
      "c1",
      "c3",
    ]);
  });

  it("keeps different makers of the same brand apart", () => {
    const rows = [
      catalogRow({ id: "c1", manufacturer: "Square" }),
      catalogRow({ id: "c2", manufacturer: "Beximco" }),
    ];
    expect(pickCatalogLinkRows(rows)).toHaveLength(2);
  });

  it("respects the limit so the dialog stays phone-sized", () => {
    const rows = Array.from({ length: 10 }, (_, i) =>
      catalogRow({ id: `c${i}`, brand_name: `Brand ${i}` }),
    );
    expect(pickCatalogLinkRows(rows)).toHaveLength(6);
    expect(pickCatalogLinkRows(rows, 3)).toHaveLength(3);
  });
});
