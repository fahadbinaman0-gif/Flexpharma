import { normalizeSearchText } from "@/lib/search";

/**
 * Pure medicine-import logic (Excel / CSV opening stock).
 *
 * The server parses the uploaded file and re-runs this classification
 * both for preview and again at commit time; the browser never supplies
 * trusted rows. Prices stay decimal strings here (paisa-exact parsing,
 * no floating-point money maths) and are stored as PostgreSQL NUMERIC
 * by the existing add_batch RPC.
 */

export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 2_000;
export const IMPORT_MAX_COLUMNS = 50;

export const IMPORT_FIELDS = [
  "brandName",
  "genericName",
  "strength",
  "dosageForm",
  "manufacturer",
  "barcode",
  "packSize",
  "unit",
  "quantity",
  "batchNo",
  "expiryDate",
  "purchasePrice",
  "sellingPrice",
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];
export type ImportMapping = Record<ImportField, number | null>;

export type ImportCell = string | number | boolean | Date | null | undefined;

export type ImportRawRow = {
  rowNumber: number;
  cells: string[];
};

export type ImportIssueCode =
  | "nameRequired"
  | "fieldTooLong"
  | "quantityInvalid"
  | "purchasePriceInvalid"
  | "sellingPriceInvalid"
  | "expiryInvalid"
  | "ambiguousExisting"
  | "barcodeConflict"
  | "missingExpiryStockSkipped"
  | "missingSellingPriceStockSkipped"
  | "missingPurchasePrice"
  | "belowCost"
  | "expiredBatch"
  | "multipleCatalogMatches"
  | "generatedBatch"
  | "duplicateBatch"
  | "alreadyInPharmacy"
  | "duplicateInFile";

export type ImportMedicineFields = {
  brandName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
  barcode: string | null;
  packSize: string | null;
  unit: string | null;
};

export type NormalizedImportRow = ImportMedicineFields & {
  rowNumber: number;
  quantity: number;
  batchNo: string | null;
  generatedBatch: boolean;
  expiryDate: string | null;
  /** Decimal string, paisa-exact; "0.00" when blank. */
  purchasePrice: string;
  /** Decimal string, or null when blank / zero (stock is then skipped). */
  sellingPrice: string | null;
  stockEligible: boolean;
  errors: ImportIssueCode[];
  warnings: ImportIssueCode[];
};

export type ImportCandidate = {
  id: string;
  brandName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
  barcode?: string | null;
  packSize?: string | null;
  unit?: string | null;
};

export type ExistingImportBatch = {
  medicineId: string;
  batchNo: string;
};

export type ImportRowStatus =
  | "catalog"
  | "create"
  | "existing"
  | "duplicate"
  | "invalid";

export type ImportRowAction =
  | "create_medicine"
  | "create_medicine_and_batch"
  | "add_batch"
  | "skip"
  | "invalid";

export type ClassifiedImportRow = NormalizedImportRow & {
  status: ImportRowStatus;
  action: ImportRowAction;
  reasons: ImportIssueCode[];
  /** Existing pharmacy medicine id, when resolved to one. */
  existingMedicineId: string | null;
  /** Catalog row id, when exactly one catalog medicine matched. */
  catalogId: string | null;
  /** Stable key grouping rows that create / reuse the same new medicine. */
  plannedMedicineKey: string | null;
  /** Fields that will be written for a new medicine (catalog overlaid). */
  resolved: ImportMedicineFields;
};

export type ImportSummary = {
  totalRows: number;
  catalog: number;
  create: number;
  existing: number;
  duplicate: number;
  invalid: number;
  newMedicines: number;
  batchesToAdd: number;
  warnings: number;
};

export type ImportPlanCheck = {
  currentMedicines: number;
  newMedicines: number;
  maxMedicines: number | null;
  exceeded: boolean;
};

const HEADER_ALIASES: Record<ImportField, string[]> = {
  brandName: [
    "brand name",
    "medicine name",
    "product name",
    "item name",
    "drug name",
    "brand",
    "medicine",
    "product",
    "item",
    "name",
    "ওষুধের নাম",
    "ঔষধের নাম",
    "ব্র্যান্ডের নাম",
    "নাম",
  ],
  genericName: [
    "generic name",
    "generic",
    "composition",
    "জেনেরিক নাম",
    "জেনেরিক",
  ],
  strength: ["strength", "power", "শক্তি", "মাত্রা"],
  dosageForm: [
    "dosage form",
    "dosage",
    "form",
    "type",
    "medicine type",
    "product type",
    "ডোজ ফর্ম",
    "ধরন",
  ],
  manufacturer: [
    "manufacturer",
    "company",
    "company name",
    "maker",
    "brand company",
    "প্রস্তুতকারক",
    "কোম্পানি",
  ],
  barcode: ["barcode", "bar code", "ean", "upc", "বারকোড"],
  packSize: ["pack size", "pack", "packing", "প্যাকের আকার"],
  unit: ["unit", "uom", "একক"],
  quantity: [
    "quantity",
    "qty",
    "stock",
    "stock quantity",
    "opening stock",
    "current stock",
    "units",
    "pcs",
    "pieces",
    "পরিমাণ",
    "স্টক",
  ],
  batchNo: [
    "batch no",
    "batch number",
    "batch",
    "lot no",
    "lot number",
    "lot",
    "ব্যাচ নম্বর",
    "ব্যাচ",
  ],
  expiryDate: [
    "expiry date",
    "expiry",
    "expire date",
    "expiration date",
    "exp date",
    "exp",
    "মেয়াদের তারিখ",
    "মেয়াদ",
  ],
  purchasePrice: [
    "purchase price",
    "buying price",
    "buy price",
    "cost price",
    "cost",
    "tp",
    "trade price",
    "ক্রয়মূল্য",
    "কেনা দাম",
  ],
  sellingPrice: [
    "selling price",
    "sale price",
    "retail price",
    "mrp",
    "price",
    "unit price",
    "বিক্রয়মূল্য",
    "বিক্রির দাম",
    "এমআরপি",
    "দাম",
  ],
};

function normalizeHeader(value: string): string {
  return normalizeSearchText(value);
}

const NORMALIZED_ALIASES = Object.fromEntries(
  IMPORT_FIELDS.map((field) => [
    field,
    HEADER_ALIASES[field].map(normalizeHeader),
  ]),
) as Record<ImportField, string[]>;

/**
 * Auto-detect which spreadsheet column feeds each import field.
 * Exact header aliases win; otherwise a header that contains an alias
 * (or is contained by one) scores lower. Each column and each field is
 * used at most once, highest score first — so "Selling price" never
 * steals the purchase-price column and vice versa.
 */
export function detectImportMapping(headers: string[]): ImportMapping {
  const normalized = headers.map(normalizeHeader);
  const candidates: Array<{ field: ImportField; column: number; score: number }> =
    [];
  for (const field of IMPORT_FIELDS) {
    normalized.forEach((header, column) => {
      if (header === "") return;
      let score = 0;
      for (const alias of NORMALIZED_ALIASES[field]) {
        if (header === alias) score = Math.max(score, 100);
        else if (header.startsWith(alias) || alias.startsWith(header)) {
          score = Math.max(score, 70);
        } else if (header.includes(alias) || alias.includes(header)) {
          score = Math.max(score, 50);
        }
      }
      // A bare "price" column is the selling price only when no more
      // specific price column exists; exact-alias scoring above keeps
      // "purchase price" / "selling price" ahead of it.
      if (score > 0) candidates.push({ field, column, score });
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const mapping = Object.fromEntries(
    IMPORT_FIELDS.map((field) => [field, null]),
  ) as ImportMapping;
  const usedColumns = new Set<number>();
  for (const candidate of candidates) {
    if (mapping[candidate.field] !== null) continue;
    if (usedColumns.has(candidate.column)) continue;
    mapping[candidate.field] = candidate.column;
    usedColumns.add(candidate.column);
  }
  return mapping;
}

export function validateImportMapping(
  mapping: ImportMapping,
  columnCount: number,
): boolean {
  if (mapping.brandName === null) return false;
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    const column = mapping[field];
    if (column === null) continue;
    if (!Number.isInteger(column) || column < 0 || column >= columnCount) {
      return false;
    }
    if (used.has(column)) return false;
    used.add(column);
  }
  return true;
}

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toLatinDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) =>
    String(BENGALI_DIGITS.indexOf(digit)),
  );
}

export function cellToString(cell: ImportCell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return "";
    return cell.toISOString().slice(0, 10);
  }
  return String(cell).trim();
}

/**
 * Parse a whole-unit quantity. Blank means 0 (medicine only).
 * Returns null for anything that is not a whole number >= 0.
 */
export function parseImportQuantity(raw: string): number | null {
  const cleaned = toLatinDigits(raw).replace(/[,\s]/g, "");
  if (cleaned === "") return 0;
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isSafeInteger(value) || value > 1_000_000) return null;
  return value;
}

/**
 * Parse a per-unit price into a paisa-exact decimal string.
 * Accepts ৳ / Tk / BDT markers, thousands commas and Bengali digits.
 * Blank returns null (the caller decides the default + warning);
 * an unparseable or over-precise value returns "invalid".
 */
export function parseImportPrice(raw: string): string | null | "invalid" {
  let cleaned = toLatinDigits(raw).trim();
  if (cleaned === "") return null;
  cleaned = cleaned
    .replace(/৳/g, "")
    .replace(/\b(?:tk|bdt|taka)\b\.?/gi, "")
    .replace(/[,\s]/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return "invalid";
  const [whole, fraction = ""] = cleaned.split(".");
  const paisa =
    BigInt(whole) * BigInt(100) + BigInt((fraction + "00").slice(0, 2));
  // NUMERIC(12,2) ceiling.
  if (paisa > BigInt("999999999999")) return "invalid";
  const taka = paisa / BigInt(100);
  const rest = paisa % BigInt(100);
  return `${taka.toString()}.${rest.toString().padStart(2, "0")}`;
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function lastDayOfMonth(year: number, month: number): string {
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
  october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

/**
 * Parse an expiry cell into YYYY-MM-DD. Accepts ISO dates, the
 * Bangladeshi day-first forms (31/12/2027, 31-12-2027), month/year
 * (12/2027, Dec 2027 — stored as the last day of the month, the same
 * convention as the Add stock picker) and Excel serial numbers.
 * Blank returns null; anything else unparseable returns "invalid".
 * An expiry is never invented.
 */
export function parseImportExpiry(raw: string): string | null | "invalid" {
  const cleaned = toLatinDigits(raw).trim();
  if (cleaned === "") return null;

  // Excel serial date (days since 1899-12-30), only in a plausible
  // expiry window so a stray quantity is never read as a date.
  if (/^\d{5}(?:\.\d+)?$/.test(cleaned)) {
    const serial = Math.floor(Number(cleaned));
    if (serial >= 40_000 && serial <= 80_000) {
      const date = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
      return date.toISOString().slice(0, 10);
    }
    return "invalid";
  }

  let match = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    const [, y, m, d] = match.map(Number);
    return isRealDate(y, m, d)
      ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      : "invalid";
  }

  match = cleaned.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (match) {
    const [, d, m, y] = match.map(Number);
    return isRealDate(y, m, d)
      ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      : "invalid";
  }

  match = cleaned.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (match) {
    const [, m, y] = match.map(Number);
    return m >= 1 && m <= 12 ? lastDayOfMonth(y, m) : "invalid";
  }

  match = cleaned.match(/^(\d{4})-(\d{1,2})$/);
  if (match) {
    const [, y, m] = match.map(Number);
    return m >= 1 && m <= 12 ? lastDayOfMonth(y, m) : "invalid";
  }

  match = cleaned.match(/^([A-Za-z]+)[\s.-]+(\d{4})$/);
  if (match) {
    const month = MONTH_NAMES[match[1].toLowerCase()];
    if (month) return lastDayOfMonth(Number(match[2]), month);
  }

  match = cleaned.match(/^(\d{1,2})[\s.-]+([A-Za-z]+)[\s.-]+(\d{4})$/);
  if (match) {
    const month = MONTH_NAMES[match[2].toLowerCase()];
    const day = Number(match[1]);
    const year = Number(match[3]);
    if (month && isRealDate(year, month, day)) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return "invalid";
}

/** Deterministic short fingerprint (FNV-1a) for generated batch numbers. */
export function importFingerprint(parts: string[]): string {
  let hash = 0x811c9dc5;
  const text = parts.join("|");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, "0");
}

function optional(value: string): string | null {
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed === "" ? null : trimmed;
}

const FIELD_LIMITS: Partial<Record<ImportField, number>> = {
  brandName: 200,
  genericName: 200,
  strength: 100,
  dosageForm: 100,
  manufacturer: 200,
  barcode: 100,
  packSize: 100,
  unit: 100,
  batchNo: 100,
};

/**
 * Turn one raw spreadsheet row into a normalized import row using the
 * chosen column mapping. Parse problems land in `errors` (row cannot
 * import) or `warnings` (row imports with the stated default).
 */
export function normalizeImportRow(
  raw: ImportRawRow,
  mapping: ImportMapping,
  todayISO: string,
): NormalizedImportRow {
  const get = (field: ImportField): string => {
    const column = mapping[field];
    if (column === null) return "";
    return (raw.cells[column] ?? "").trim();
  };
  const errors: ImportIssueCode[] = [];
  const warnings: ImportIssueCode[] = [];

  for (const field of IMPORT_FIELDS) {
    const limit = FIELD_LIMITS[field];
    if (limit !== undefined && get(field).length > limit) {
      errors.push("fieldTooLong");
      break;
    }
  }

  const brandName = get("brandName").replace(/\s+/g, " ");
  if (brandName === "") errors.push("nameRequired");

  const quantity = parseImportQuantity(get("quantity"));
  if (quantity === null) errors.push("quantityInvalid");

  const purchase = parseImportPrice(get("purchasePrice"));
  if (purchase === "invalid") errors.push("purchasePriceInvalid");
  const selling = parseImportPrice(get("sellingPrice"));
  if (selling === "invalid") errors.push("sellingPriceInvalid");

  const expiry = parseImportExpiry(get("expiryDate"));
  if (expiry === "invalid") errors.push("expiryInvalid");

  const qty = quantity ?? 0;
  const purchasePrice = purchase === null || purchase === "invalid" ? "0.00" : purchase;
  const sellingPrice =
    selling === null || selling === "invalid" || selling === "0.00"
      ? null
      : selling;
  const expiryDate = expiry === "invalid" ? null : expiry;

  let stockEligible = qty > 0 && errors.length === 0;
  if (qty > 0 && errors.length === 0) {
    if (expiryDate === null) {
      // Never invent an expiry: the medicine imports, the stock does not.
      warnings.push("missingExpiryStockSkipped");
      stockEligible = false;
    }
    if (sellingPrice === null) {
      // A ৳0 batch can never be sold at POS (Add stock refuses it too).
      warnings.push("missingSellingPriceStockSkipped");
      stockEligible = false;
    }
    if (purchase === null) warnings.push("missingPurchasePrice");
    if (
      sellingPrice !== null &&
      Number(purchasePrice) > Number(sellingPrice)
    ) {
      warnings.push("belowCost");
    }
    if (expiryDate !== null && expiryDate < todayISO) {
      warnings.push("expiredBatch");
    }
  }

  const fields: ImportMedicineFields = {
    brandName,
    genericName: optional(get("genericName")),
    strength: optional(get("strength")),
    dosageForm: optional(get("dosageForm")),
    manufacturer: optional(get("manufacturer")),
    barcode: optional(get("barcode")),
    packSize: optional(get("packSize")),
    unit: optional(get("unit")),
  };

  let batchNo = optional(get("batchNo"));
  let generatedBatch = false;
  if (stockEligible && batchNo === null) {
    // A stable fingerprint batch number: re-importing the same file
    // hits the same batch and is skipped as a duplicate instead of
    // doubling stock, while a genuinely different row gets its own.
    batchNo = `IMPORT-${importFingerprint([
      medicineIdentityKey(fields),
      expiryDate ?? "",
      String(qty),
      purchasePrice,
      sellingPrice ?? "",
    ])}`;
    generatedBatch = true;
    warnings.push("generatedBatch");
  }

  return {
    ...fields,
    rowNumber: raw.rowNumber,
    quantity: qty,
    batchNo,
    generatedBatch,
    expiryDate,
    purchasePrice,
    sellingPrice,
    stockEligible,
    errors,
    warnings,
  };
}

export function medicineIdentityKey(fields: ImportMedicineFields): string {
  return [
    fields.brandName,
    fields.genericName,
    fields.strength,
    fields.dosageForm,
    fields.manufacturer,
  ]
    .map((value) => normalizeSearchText(value))
    .join("|");
}

function brandMatches(
  row: ImportMedicineFields,
  candidate: ImportCandidate,
): boolean {
  const rowBrand = normalizeSearchText(row.brandName);
  const candidateBrand = normalizeSearchText(candidate.brandName);
  if (rowBrand === candidateBrand) return true;
  // "Napa 500" in the file vs brand "Napa" + strength "500 mg" stored.
  if (
    candidate.strength &&
    normalizeSearchText(`${candidate.brandName} ${candidate.strength}`) ===
      rowBrand
  ) {
    return true;
  }
  if (
    row.strength &&
    normalizeSearchText(`${row.brandName} ${row.strength}`) === candidateBrand
  ) {
    return true;
  }
  // "Napa 500" in the file vs brand "Napa" + strength "500 mg": the
  // file carries the strength number inside the brand, without unit.
  if (candidate.strength && rowBrand.startsWith(candidateBrand)) {
    const remainder = rowBrand.slice(candidateBrand.length);
    const strengthNorm = normalizeSearchText(candidate.strength);
    if (
      remainder !== "" &&
      (strengthNorm.startsWith(remainder) ||
        (/^\d+$/.test(remainder) && strengthNorm.startsWith(remainder)))
    ) {
      return true;
    }
  }
  if (row.strength && candidateBrand.startsWith(rowBrand)) {
    const remainder = candidateBrand.slice(rowBrand.length);
    const strengthNorm = normalizeSearchText(row.strength);
    if (remainder !== "" && strengthNorm.startsWith(remainder)) return true;
  }
  return false;
}

function candidateMatches(
  row: ImportMedicineFields,
  candidate: ImportCandidate,
): boolean {
  if (!brandMatches(row, candidate)) return false;
  const pairs: Array<[string | null, string | null]> = [
    [row.genericName, candidate.genericName],
    [row.strength, candidate.strength],
    [row.dosageForm, candidate.dosageForm],
    [row.manufacturer, candidate.manufacturer],
  ];
  // A field the file leaves blank is a wildcard; a field it fills in
  // must agree with the candidate.
  return pairs.every(
    ([rowValue, candidateValue]) =>
      rowValue === null ||
      normalizeSearchText(rowValue) === normalizeSearchText(candidateValue),
  );
}

function resolvedFromCandidate(
  row: NormalizedImportRow,
  candidate: ImportCandidate,
): ImportMedicineFields {
  return {
    brandName: candidate.brandName,
    genericName: row.genericName ?? candidate.genericName,
    strength: row.strength ?? candidate.strength,
    dosageForm: row.dosageForm ?? candidate.dosageForm,
    manufacturer: row.manufacturer ?? candidate.manufacturer,
    barcode: row.barcode ?? candidate.barcode ?? null,
    packSize: row.packSize ?? candidate.packSize ?? null,
    unit: row.unit ?? candidate.unit ?? null,
  };
}

function rowFields(row: NormalizedImportRow): ImportMedicineFields {
  return {
    brandName: row.brandName,
    genericName: row.genericName,
    strength: row.strength,
    dosageForm: row.dosageForm,
    manufacturer: row.manufacturer,
    barcode: row.barcode,
    packSize: row.packSize,
    unit: row.unit,
  };
}

/**
 * Classify every normalized row against the pharmacy's medicines and
 * batches and the catalog candidates the server fetched. Pure: the
 * same inputs always produce the same preview, and commit re-runs it
 * on freshly read data so a stale preview can never write blindly.
 *
 * Dedupe / idempotency rule: a batch is a duplicate when the same
 * medicine (existing, catalog-matched or planned from this file)
 * already has the same batch number in the default branch — the
 * database's own unique constraint — or an earlier row of this file
 * planned it. Re-importing the same file therefore adds nothing.
 */
export function classifyImportRows(
  rows: NormalizedImportRow[],
  existing: ImportCandidate[],
  existingBatches: ExistingImportBatch[],
  catalog: ImportCandidate[],
): ClassifiedImportRow[] {
  const existingBatchKeys = new Set(
    existingBatches.map(
      (batch) => `${batch.medicineId}|${normalizeSearchText(batch.batchNo)}`,
    ),
  );
  const planned = new Map<
    string,
    { fields: ImportMedicineFields; catalogId: string | null }
  >();
  const plannedBatchKeys = new Set<string>();
  const plannedBarcodes = new Map<string, string>();

  return rows.map((row) => {
    const base = {
      ...row,
      existingMedicineId: null,
      catalogId: null,
      plannedMedicineKey: null,
      resolved: rowFields(row),
      reasons: [...row.warnings],
    };
    if (row.errors.length > 0) {
      return {
        ...base,
        status: "invalid" as const,
        action: "invalid" as const,
        reasons: [...row.errors, ...row.warnings],
      };
    }

    // Barcode is the strongest identity when the file carries one.
    let existingMatch: ImportCandidate | null = null;
    if (row.barcode) {
      const byBarcode = existing.filter(
        (candidate) =>
          candidate.barcode &&
          normalizeSearchText(candidate.barcode) ===
            normalizeSearchText(row.barcode),
      );
      if (byBarcode.length === 1) existingMatch = byBarcode[0];
      const plannedKey = plannedBarcodes.get(normalizeSearchText(row.barcode));
      if (
        !existingMatch &&
        plannedKey &&
        plannedKey !== medicineIdentityKey(rowFields(row))
      ) {
        return {
          ...base,
          status: "invalid" as const,
          action: "invalid" as const,
          reasons: ["barcodeConflict", ...row.warnings],
        };
      }
    }
    if (!existingMatch) {
      const matches = existing.filter((candidate) =>
        candidateMatches(row, candidate),
      );
      if (matches.length > 1) {
        return {
          ...base,
          status: "invalid" as const,
          action: "invalid" as const,
          reasons: ["ambiguousExisting", ...row.warnings],
        };
      }
      existingMatch = matches[0] ?? null;
    }

    if (existingMatch) {
      const resolved = resolvedFromCandidate(row, existingMatch);
      if (!row.stockEligible) {
        return {
          ...base,
          resolved,
          existingMedicineId: existingMatch.id,
          status: "duplicate" as const,
          action: "skip" as const,
          reasons: ["alreadyInPharmacy", ...row.warnings],
        };
      }
      const batchKey = `${existingMatch.id}|${normalizeSearchText(row.batchNo)}`;
      if (existingBatchKeys.has(batchKey) || plannedBatchKeys.has(batchKey)) {
        return {
          ...base,
          resolved,
          existingMedicineId: existingMatch.id,
          status: "duplicate" as const,
          action: "skip" as const,
          reasons: ["duplicateBatch", ...row.warnings],
        };
      }
      plannedBatchKeys.add(batchKey);
      return {
        ...base,
        resolved,
        existingMedicineId: existingMatch.id,
        status: "existing" as const,
        action: "add_batch" as const,
      };
    }

    // A medicine planned by an earlier row of this same file.
    const identityKey = medicineIdentityKey(rowFields(row));
    let plannedKey: string | null = null;
    for (const [key, entry] of planned) {
      if (
        candidateMatches(row, { id: key, ...entry.fields }) ||
        key === identityKey
      ) {
        if (plannedKey !== null && plannedKey !== key) {
          return {
            ...base,
            status: "invalid" as const,
            action: "invalid" as const,
            reasons: ["ambiguousExisting", ...row.warnings],
          };
        }
        plannedKey = key;
      }
    }
    if (plannedKey !== null) {
      const entry = planned.get(plannedKey)!;
      if (!row.stockEligible) {
        return {
          ...base,
          resolved: entry.fields,
          catalogId: entry.catalogId,
          plannedMedicineKey: plannedKey,
          status: "duplicate" as const,
          action: "skip" as const,
          reasons: ["duplicateInFile", ...row.warnings],
        };
      }
      const batchKey = `planned:${plannedKey}|${normalizeSearchText(row.batchNo)}`;
      if (plannedBatchKeys.has(batchKey)) {
        return {
          ...base,
          resolved: entry.fields,
          catalogId: entry.catalogId,
          plannedMedicineKey: plannedKey,
          status: "duplicate" as const,
          action: "skip" as const,
          reasons: ["duplicateBatch", ...row.warnings],
        };
      }
      plannedBatchKeys.add(batchKey);
      return {
        ...base,
        resolved: entry.fields,
        catalogId: entry.catalogId,
        plannedMedicineKey: plannedKey,
        status: entry.catalogId ? ("catalog" as const) : ("create" as const),
        action: "add_batch" as const,
      };
    }

    // New medicine: exactly one catalog match copies the catalog row;
    // several matches create the medicine as entered (never guess).
    const catalogMatches = catalog.filter((candidate) =>
      candidateMatches(row, candidate),
    );
    const reasons = [...row.warnings];
    let catalogId: string | null = null;
    let resolved = rowFields(row);
    if (catalogMatches.length === 1) {
      catalogId = catalogMatches[0].id;
      resolved = resolvedFromCandidate(row, catalogMatches[0]);
    } else if (catalogMatches.length > 1) {
      reasons.push("multipleCatalogMatches");
    }
    planned.set(identityKey, { fields: resolved, catalogId });
    if (row.barcode) {
      plannedBarcodes.set(normalizeSearchText(row.barcode), identityKey);
    }
    if (row.stockEligible) {
      plannedBatchKeys.add(
        `planned:${identityKey}|${normalizeSearchText(row.batchNo)}`,
      );
    }
    return {
      ...base,
      resolved,
      catalogId,
      plannedMedicineKey: identityKey,
      reasons,
      status: catalogId ? ("catalog" as const) : ("create" as const),
      action: row.stockEligible
        ? ("create_medicine_and_batch" as const)
        : ("create_medicine" as const),
    };
  });
}

export function summarizeImport(rows: ClassifiedImportRow[]): ImportSummary {
  const summary: ImportSummary = {
    totalRows: rows.length,
    catalog: 0,
    create: 0,
    existing: 0,
    duplicate: 0,
    invalid: 0,
    newMedicines: 0,
    batchesToAdd: 0,
    warnings: 0,
  };
  const newKeys = new Set<string>();
  for (const row of rows) {
    summary[row.status] += 1;
    if (
      row.action === "create_medicine" ||
      row.action === "create_medicine_and_batch"
    ) {
      if (row.plannedMedicineKey) newKeys.add(row.plannedMedicineKey);
    }
    if (
      row.action === "create_medicine_and_batch" ||
      row.action === "add_batch"
    ) {
      summary.batchesToAdd += 1;
    }
    if (row.warnings.length > 0 && row.status !== "invalid") {
      summary.warnings += 1;
    }
  }
  summary.newMedicines = newKeys.size;
  return summary;
}

/**
 * Plan-limit preflight: when the file would take the pharmacy over
 * its plan's medicine limit, the whole import stops before anything
 * is written (no partial import), with the counts shown to the user.
 */
export function checkImportPlanLimit(
  currentMedicines: number,
  newMedicines: number,
  maxMedicines: number | null,
): ImportPlanCheck {
  return {
    currentMedicines,
    newMedicines,
    maxMedicines,
    exceeded:
      maxMedicines !== null &&
      currentMedicines + newMedicines > maxMedicines,
  };
}

/**
 * Minimal, strict CSV parser: quoted fields, escaped quotes, CRLF,
 * BOM, and comma / semicolon / tab delimiters (detected from the
 * header line). Returns rows of raw string cells.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map(
    (delimiter) => firstLine.split(delimiter).length - 1,
  );
  const delimiter = [",", ";", "\t"][counts.indexOf(Math.max(...counts))];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Sample CSV the user can download, fill in and upload back. */
export const IMPORT_TEMPLATE_CSV = [
  "Medicine name,Generic name,Strength,Dosage form,Company,Barcode,Pack size,Unit,Quantity,Batch number,Expiry date,Purchase price (per unit),Selling price (per unit)",
  "Napa,Paracetamol,500 mg,Tablet,Beximco Pharmaceuticals Ltd.,,10 tablets,tablet,100,NP-2401,2027-03-31,0.90,1.20",
  "Seclo,Omeprazole,20 mg,Capsule,Square Pharmaceuticals Ltd.,,14 capsules,capsule,56,SC-118,2027-01-31,4.50,6.00",
  "",
].join("\n");

export type ImportErrorCode =
  | "noFile"
  | "fileTooLarge"
  | "unsupportedFile"
  | "emptyFile"
  | "unparseableFile"
  | "tooManyRows"
  | "tooManyColumns"
  | "mappingInvalid"
  | "nameColumnRequired"
  | "forbidden"
  | "planLimit"
  | "noBranch"
  | "catalogUnavailable"
  | "importFailed";

export type MedicineImportPreview = {
  fileName: string;
  headers: string[];
  mapping: ImportMapping;
  rows: ClassifiedImportRow[];
  summary: ImportSummary;
  plan: ImportPlanCheck;
  branchName: string;
  purchasePriceHidden: boolean;
  ignoredEmptyRows: number;
};

export type MedicineImportResult = {
  createdMedicines: number;
  addedBatches: number;
  skippedRows: number;
  failedRows: Array<{ rowNumber: number; message: string }>;
};
