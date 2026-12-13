import { barcodesMatch } from "@/lib/barcode";
import { medicineMatchesQuery, medicineSearchRank } from "@/lib/search";
import type {
  MedicineCatalogRow,
  MedicineRow,
} from "@/lib/supabase/database.types";

/**
 * Candidates for the POS "barcode not linked yet" dialog
 * (2026-12-12): the pharmacy's own medicines the scanned box
 * could belong to. Stocked medicines come first (linking one
 * puts it straight in the cart), then the zero-stock ones
 * (linking still saves the barcode; stock comes after). Within
 * each group the POS name ranking applies, so the exact brand
 * the counter typed is on top.
 *
 * A medicine that already carries this exact barcode is left
 * out — there is nothing to link. One carrying a DIFFERENT
 * barcode stays in, flagged, because linking replaces it and
 * the counter must see that before tapping.
 */

export type BarcodeLinkCandidate = {
  medicine: MedicineRow;
  /** Sellable units right now; 0 for the zero-stock group. */
  availableQty: number;
  /** A different barcode is already saved for this medicine. */
  hasDifferentBarcode: boolean;
};

type StockedEntry = { medicine: MedicineRow; availableQty: number };

function matchesName(medicine: MedicineRow, term: string): boolean {
  return medicineMatchesQuery(
    [
      medicine.brand_name,
      medicine.generic_name,
      medicine.strength,
      medicine.dosage_form,
      medicine.manufacturer,
    ],
    term,
  );
}

function byRank(term: string) {
  return (a: MedicineRow, b: MedicineRow) => {
    const rank =
      medicineSearchRank(a.brand_name, a.generic_name, term) -
      medicineSearchRank(b.brand_name, b.generic_name, term);
    return rank !== 0
      ? rank
      : a.brand_name.localeCompare(b.brand_name);
  };
}

export function searchBarcodeLinkCandidates(
  stocked: StockedEntry[],
  outOfStock: MedicineRow[],
  code: string,
  term: string,
  limit = 8,
): BarcodeLinkCandidate[] {
  const trimmed = term.trim();
  if (trimmed === "") return [];
  const candidate = (
    medicine: MedicineRow,
    availableQty: number,
  ): BarcodeLinkCandidate => ({
    medicine,
    availableQty,
    hasDifferentBarcode:
      !!medicine.barcode &&
      medicine.barcode.trim() !== "" &&
      !barcodesMatch(medicine.barcode, code),
  });
  const usable = (medicine: MedicineRow) =>
    !barcodesMatch(medicine.barcode, code) && matchesName(medicine, trimmed);

  const stockedMatches = stocked
    .filter((entry) => usable(entry.medicine))
    .sort((a, b) => byRank(trimmed)(a.medicine, b.medicine))
    .map((entry) => candidate(entry.medicine, entry.availableQty));
  const zeroMatches = outOfStock
    .filter(usable)
    .sort(byRank(trimmed))
    .map((medicine) => candidate(medicine, 0));
  return [...stockedMatches, ...zeroMatches].slice(0, limit);
}

/**
 * Catalogue rows for the same dialog (owner's phone test,
 * 2026-12-12, second dead end): the scanned box's medicine may
 * not be in the pharmacy at all yet — "Alarid" matched nothing —
 * so the dialog also offers DGDA catalogue matches. Picking one
 * copies it into the pharmacy with the barcode saved, then Add
 * stock opens. The catalogue can hold near-identical rows (same
 * brand, generic, strength, form and maker under different ids);
 * the counter sees each medicine once, best-ranked first, and
 * the list stays short enough for a phone.
 */
export type CatalogLinkRow = MedicineCatalogRow & { added: boolean };

export function pickCatalogLinkRows(
  rows: CatalogLinkRow[],
  limit = 6,
): CatalogLinkRow[] {
  const seen = new Set<string>();
  const picked: CatalogLinkRow[] = [];
  for (const row of rows) {
    const key = [
      row.brand_name,
      row.generic_name,
      row.strength,
      row.dosage_form,
      row.manufacturer,
    ]
      .map((value) => (value ?? "").trim().toLowerCase())
      .join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  return picked;
}
