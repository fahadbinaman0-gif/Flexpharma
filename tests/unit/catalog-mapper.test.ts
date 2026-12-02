import { describe, expect, it } from "vitest";
import {
  mapBdMedDataRow,
  catalogDedupeKey,
  type CatalogInsert,
} from "@/lib/catalog/bdmeddata";

describe("mapBdMedDataRow", () => {
  it("maps a full allopathic row, keeping the DGDA retail price", () => {
    const row = mapBdMedDataRow("allopathic", {
      SL: "1",
      "Name of the Pharmaceutical": "ACI HealthCare Limited",
      "Brand Name": "Nimocon 500",
      "Generic Name": "Azithromycin",
      Strength: "500 mg",
      "Dosage Description": "Tablet",
      "Retail Price(TK.)": "25",
      "Use for": "Human",
    });
    expect(row).toEqual({
      system: "allopathic",
      brand_name: "Nimocon 500",
      generic_name: "Azithromycin",
      strength: "500 mg",
      dosage_form: "Tablet",
      manufacturer: "ACI HealthCare Limited",
      retail_price: 25,
      use_for: "Human",
      source_ref: "allopathic-1",
    });
  });

  it("turns an unusable price into null instead of inventing one", () => {
    expect(
      mapBdMedDataRow("allopathic", {
        SL: "2",
        "Name of the Pharmaceutical": "X Ltd.",
        "Brand Name": "NoPrice",
        "Generic Name": "Paracetamol",
        Strength: "500 mg",
        "Dosage Description": "Tablet",
        "Retail Price(TK.)": "N/A",
        "Use for": "Human",
      })?.retail_price,
    ).toBeNull();
    expect(
      mapBdMedDataRow("allopathic", {
        SL: "3",
        "Name of the Pharmaceutical": "X Ltd.",
        "Brand Name": "ZeroPrice",
        "Generic Name": "Paracetamol",
        Strength: "500 mg",
        "Dosage Description": "Tablet",
        "Retail Price(TK.)": "0",
        "Use for": "Human",
      })?.retail_price,
    ).toBeNull();
  });

  it("skips a row with no brand name", () => {
    expect(
      mapBdMedDataRow("allopathic", {
        SL: "4",
        "Name of the Pharmaceutical": "X Ltd.",
        "Brand Name": "   ",
        "Generic Name": "Paracetamol",
        Strength: "500 mg",
        "Dosage Description": "Tablet",
        "Retail Price(TK.)": "10",
        "Use for": "Human",
      }),
    ).toBeNull();
  });

  it("maps a non-allopathic row: combined generic, no strength or price", () => {
    expect(
      mapBdMedDataRow("ayurvedic", {
        SL: "1",
        "Name of the Pharmaceutical": "A B Laboratories (Ayurvedic)",
        "Brand Name": "Gasmo",
        "Dosage Description": "Capsule",
        "Generic Name and Strength": "Amlapittantak Churna",
      }),
    ).toEqual({
      system: "ayurvedic",
      brand_name: "Gasmo",
      generic_name: "Amlapittantak Churna",
      strength: null,
      dosage_form: "Capsule",
      manufacturer: "A B Laboratories (Ayurvedic)",
      retail_price: null,
      use_for: null,
      source_ref: "ayurvedic-1",
    });
  });

  it("trims values and turns empty strings into null", () => {
    const row = mapBdMedDataRow("unani", {
      SL: "9",
      "Name of the Pharmaceutical": "  4-S Labaratories (Unani) ",
      "Brand Name": "  Harbikof ",
      "Dosage Description": "",
      "Generic Name and Strength": "Sharbat Tulsi",
    });
    expect(row?.brand_name).toBe("Harbikof");
    expect(row?.manufacturer).toBe("4-S Labaratories (Unani)");
    expect(row?.dosage_form).toBeNull();
  });

  it("dedupe key separates rows that differ in one field only", () => {
    const base: CatalogInsert = {
      system: "allopathic",
      brand_name: "Napa",
      generic_name: "Paracetamol",
      strength: "500 mg",
      dosage_form: "Tablet",
      manufacturer: "Beximco",
      retail_price: null,
      use_for: "Human",
      source_ref: "allopathic-1",
    };
    expect(catalogDedupeKey(base)).toBe(
      catalogDedupeKey({ ...base, source_ref: "allopathic-2" }),
    );
    expect(catalogDedupeKey(base)).not.toBe(
      catalogDedupeKey({ ...base, strength: "250 mg" }),
    );
    expect(catalogDedupeKey(base)).not.toBe(
      catalogDedupeKey({ ...base, manufacturer: "Square" }),
    );
  });
});
