/**
 * BDMedData → medicine_catalog mapping (Phase 15).
 *
 * Source: BDMedData (Shakib Absar et al., 2025) — 51,755 medicines
 * registered with Bangladesh's DGDA, CC BY 4.0. Five JSON files, one
 * per therapeutic system. The files differ: allopathic rows carry
 * separate Generic Name / Strength / Retail Price / Use for fields,
 * while the other four carry one combined "Generic Name and Strength"
 * field and no price. Nothing here invents data: values are trimmed,
 * empty becomes null, an unusable price ('N/A', 0) becomes null, and
 * a row with no brand name is skipped. The import script and the
 * unit tests both use this one module.
 */

export type CatalogSystem =
  | "allopathic"
  | "ayurvedic"
  | "herbal"
  | "homeopathic_biochemic"
  | "unani";

export const CATALOG_SYSTEMS: { system: CatalogSystem; file: string }[] = [
  { system: "allopathic", file: "allopathic.json" },
  { system: "ayurvedic", file: "ayurvedic.json" },
  { system: "herbal", file: "herbal.json" },
  { system: "homeopathic_biochemic", file: "homeopathic_and_biochemic.json" },
  { system: "unani", file: "unani.json" },
];

export type CatalogInsert = {
  system: CatalogSystem;
  brand_name: string;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  retail_price: number | null;
  use_for: "Human" | "Animal" | null;
  source_ref: string;
};

function text(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value.trim() : "";
}

function nullable(row: Record<string, unknown>, key: string): string | null {
  const value = text(row, key);
  return value === "" ? null : value;
}

function price(row: Record<string, unknown>): number | null {
  const raw = text(row, "Retail Price(TK.)");
  if (raw === "" || raw.toLowerCase() === "n/a") return null;
  const value = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}

/**
 * Map one BDMedData JSON row to a catalog insert, or null when the
 * row has no brand name and must be skipped.
 */
export function mapBdMedDataRow(
  system: CatalogSystem,
  row: Record<string, unknown>,
): CatalogInsert | null {
  const brandName = text(row, "Brand Name");
  if (brandName === "") return null;
  const sl = text(row, "SL");
  if (system === "allopathic") {
    const useFor = text(row, "Use for");
    return {
      system,
      brand_name: brandName,
      generic_name: nullable(row, "Generic Name"),
      strength: nullable(row, "Strength"),
      dosage_form: nullable(row, "Dosage Description"),
      manufacturer: nullable(row, "Name of the Pharmaceutical"),
      retail_price: price(row),
      use_for: useFor === "Human" || useFor === "Animal" ? useFor : null,
      source_ref: sl === "" ? system : `${system}-${sl}`,
    };
  }
  return {
    system,
    brand_name: brandName,
    // The other systems carry one combined field, e.g. "Nat Phos 3X".
    // It goes into generic_name whole; strength stays null rather
    // than guessing a split.
    generic_name: nullable(row, "Generic Name and Strength"),
    strength: null,
    dosage_form: nullable(row, "Dosage Description"),
    manufacturer: nullable(row, "Name of the Pharmaceutical"),
    retail_price: null,
    use_for: null,
    source_ref: sl === "" ? system : `${system}-${sl}`,
  };
}

/** The dedupe key: same system + brand + generic + strength + form + maker, once. */
export function catalogDedupeKey(row: CatalogInsert): string {
  return [
    row.system,
    row.brand_name,
    row.generic_name ?? "",
    row.strength ?? "",
    row.dosage_form ?? "",
    row.manufacturer ?? "",
  ].join("\u0000");
}
