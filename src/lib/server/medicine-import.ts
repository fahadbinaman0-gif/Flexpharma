import { readSheet } from "read-excel-file/node";
import { createClient } from "@/lib/supabase/server";
import { todayDhakaISO } from "@/lib/dates";
import {
  IMPORT_MAX_COLUMNS,
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_ROWS,
  cellToString,
  checkImportPlanLimit,
  classifyImportRows,
  detectImportMapping,
  normalizeImportRow,
  parseCsv,
  summarizeImport,
  validateImportMapping,
  type ClassifiedImportRow,
  type ExistingImportBatch,
  type ImportCandidate,
  type ImportErrorCode,
  type ImportMapping,
  type ImportRawRow,
  type MedicineImportPreview,
  type MedicineImportResult,
  type NormalizedImportRow,
} from "@/lib/medicine-import";
import { listBranches } from "@/lib/server/inventory";
import {
  AuthError,
  requirePermission,
} from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { getMyPlan } from "@/lib/server/plan-limits";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { PLANS } from "@/lib/subscriptions/plans";
import { defaultPackSize } from "@/lib/strip-pricing";

/**
 * Excel / CSV medicine import (server only).
 *
 * The uploaded file is parsed here, never in the browser, and the
 * classification is re-run from fresh database reads at commit time —
 * a preview is advice, not authority. New medicines are plain inserts
 * (plan limit preflighted for the whole file); opening stock goes
 * through the same add_batch RPC as Add stock, so every unit lands in
 * the stock_movements ledger as an ADJUSTMENT_IN "Initial stock"
 * movement. No migration: dedupe rides on the existing
 * (organization, branch, medicine, batch_no) unique constraint.
 */

const PAGE_SIZE = 1000;

export type PreparedMedicineImport = {
  organizationId: string;
  branchId: string;
  branchName: string;
  fileName: string;
  headers: string[];
  mapping: ImportMapping;
  rows: ClassifiedImportRow[];
  preview: MedicineImportPreview;
};

export type PrepareImportResult =
  | { ok: true; prepared: PreparedMedicineImport }
  | { ok: false; errorCode: ImportErrorCode };

type ParsedFile =
  | {
      ok: true;
      headers: string[];
      rows: ImportRawRow[];
      ignoredEmptyRows: number;
    }
  | { ok: false; errorCode: ImportErrorCode };

async function parseImportFile(file: File): Promise<ParsedFile> {
  if (file.size === 0) return { ok: false, errorCode: "emptyFile" };
  if (file.size > IMPORT_MAX_FILE_BYTES) {
    return { ok: false, errorCode: "fileTooLarge" };
  }
  const name = file.name.toLowerCase();
  const isXlsx = name.endsWith(".xlsx");
  const isCsv = name.endsWith(".csv");
  if (!isXlsx && !isCsv) return { ok: false, errorCode: "unsupportedFile" };

  const buffer = Buffer.from(await file.arrayBuffer());
  let table: string[][];
  try {
    if (isXlsx) {
      // An .xlsx is a ZIP archive; refuse anything else wearing the name.
      if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        return { ok: false, errorCode: "unparseableFile" };
      }
      const sheet = await readSheet(buffer);
      table = sheet.map((row) => row.map((cell) => cellToString(cell)));
    } else {
      if (buffer.includes(0)) {
        return { ok: false, errorCode: "unparseableFile" };
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      table = parseCsv(text).map((row) => row.map((cell) => cell.trim()));
    }
  } catch {
    return { ok: false, errorCode: "unparseableFile" };
  }

  const headerIndex = table.findIndex((row) =>
    row.some((cell) => cell.trim() !== ""),
  );
  if (headerIndex === -1) return { ok: false, errorCode: "emptyFile" };
  const headers = table[headerIndex].map((cell) => cell.trim());
  while (headers.length > 0 && headers[headers.length - 1] === "") {
    headers.pop();
  }
  if (headers.length === 0) return { ok: false, errorCode: "emptyFile" };
  if (headers.length > IMPORT_MAX_COLUMNS) {
    return { ok: false, errorCode: "tooManyColumns" };
  }

  const rows: ImportRawRow[] = [];
  let ignoredEmptyRows = 0;
  for (let index = headerIndex + 1; index < table.length; index += 1) {
    const cells = table[index];
    if (cells.every((cell) => cell.trim() === "")) {
      ignoredEmptyRows += 1;
      continue;
    }
    if (cells.length > IMPORT_MAX_COLUMNS) {
      return { ok: false, errorCode: "tooManyColumns" };
    }
    rows.push({ rowNumber: index + 1, cells });
    if (rows.length > IMPORT_MAX_ROWS) {
      return { ok: false, errorCode: "tooManyRows" };
    }
  }
  if (rows.length === 0) return { ok: false, errorCode: "emptyFile" };
  return { ok: true, headers, rows, ignoredEmptyRows };
}

function parseMappingField(
  raw: FormDataEntryValue | null,
  headers: string[],
): ImportMapping | null {
  if (typeof raw !== "string" || raw.trim() === "") {
    return detectImportMapping(headers);
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const detected = detectImportMapping(headers);
    const mapping = { ...detected };
    for (const field of Object.keys(detected) as Array<keyof ImportMapping>) {
      const value = parsed[field];
      if (value === null || value === undefined) mapping[field] = null;
      else if (typeof value === "number") mapping[field] = value;
      else return null;
    }
    return mapping;
  } catch {
    return null;
  }
}

async function loadExistingMedicines(
  organizationId: string,
): Promise<ImportCandidate[]> {
  const supabase = await createClient();
  const candidates: ImportCandidate[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("medicines")
      .select(
        "id, brand_name, generic_name, strength, dosage_form, manufacturer, barcode, pack_size, unit",
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("brand_name", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    for (const row of data) {
      candidates.push({
        id: row.id,
        brandName: row.brand_name,
        genericName: row.generic_name,
        strength: row.strength,
        dosageForm: row.dosage_form,
        manufacturer: row.manufacturer,
        barcode: row.barcode,
        packSize: row.pack_size,
        unit: row.unit,
      });
    }
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return candidates;
}

async function loadExistingBatches(
  organizationId: string,
  branchId: string,
): Promise<ExistingImportBatch[]> {
  const supabase = await createClient();
  const batches: ExistingImportBatch[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("inventory_batches")
      .select("medicine_id, batch_no")
      .eq("organization_id", organizationId)
      .eq("branch_id", branchId)
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    for (const row of data) {
      batches.push({ medicineId: row.medicine_id, batchNo: row.batch_no });
    }
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return batches;
}

function catalogBrandTerms(rows: NormalizedImportRow[]): string[] {
  const terms = new Set<string>();
  const addVariants = (brand: string) => {
    const trimmed = brand.trim();
    if (trimmed === "") return;
    terms.add(trimmed);
    terms.add(trimmed.toLowerCase());
    terms.add(trimmed.toUpperCase());
    terms.add(
      trimmed
        .toLowerCase()
        .replace(/\b\p{L}/gu, (letter) => letter.toUpperCase()),
    );
  };
  for (const row of rows) {
    addVariants(row.brandName);
    // "Napa 500" in the file, "Napa" in the catalog.
    addVariants(
      row.brandName.replace(
        /\s+\d+(?:\.\d+)?\s*(?:mg|mcg|g|gm|ml|%)?$/i,
        "",
      ),
    );
  }
  return [...terms];
}

async function loadCatalogCandidates(
  rows: NormalizedImportRow[],
): Promise<ImportCandidate[] | null> {
  const terms = catalogBrandTerms(rows);
  if (terms.length === 0) return [];
  const supabase = await createClient();
  const byId = new Map<string, ImportCandidate>();
  for (let start = 0; start < terms.length; start += 200) {
    const chunk = terms.slice(start, start + 200);
    let from = 0;
    for (;;) {
      const { data, error } = await supabase
        .from("medicine_catalog")
        .select(
          "id, brand_name, generic_name, strength, dosage_form, manufacturer",
        )
        .in("brand_name", chunk)
        .range(from, from + PAGE_SIZE - 1);
      if (error || !data) return null;
      for (const row of data) {
        byId.set(row.id, {
          id: row.id,
          brandName: row.brand_name,
          genericName: row.generic_name,
          strength: row.strength,
          dosageForm: row.dosage_form,
          manufacturer: row.manufacturer,
        });
      }
      if (data.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
  }
  return [...byId.values()];
}

/**
 * Gate, parse and classify an uploaded file. Used for both preview
 * (read-only) and commit (fresh reads, usable subscription required).
 * Import needs BOTH module switches — Medicines to create medicines,
 * Inventory to add batches — and an Owner/Manager role, because the
 * database itself (RLS + add_batch) refuses Staff writes.
 */
export async function prepareMedicineImport(
  formData: FormData,
  options: { forCommit: boolean },
): Promise<PrepareImportResult> {
  let ctx;
  try {
    ctx = await requirePermission("medicines.manage");
    await requirePermission("inventory.manage");
    if (ctx.membership.role === "staff") {
      throw new AuthError(
        "forbidden",
        "Only the Owner or a Manager can import medicines.",
      );
    }
    if (options.forCommit) await requireUsableSubscription();
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, errorCode: "forbidden" };
    }
    throw error;
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, errorCode: "noFile" };
  }
  const parsed = await parseImportFile(file);
  if (!parsed.ok) return parsed;

  const mapping = parseMappingField(formData.get("mapping"), parsed.headers);
  if (mapping === null) return { ok: false, errorCode: "mappingInvalid" };
  if (mapping.brandName === null) {
    return { ok: false, errorCode: "nameColumnRequired" };
  }
  if (!validateImportMapping(mapping, parsed.headers.length)) {
    return { ok: false, errorCode: "mappingInvalid" };
  }

  const branches = await listBranches();
  const branch = branches[0];
  if (!branch) return { ok: false, errorCode: "noBranch" };

  const today = todayDhakaISO();
  const normalized = parsed.rows.map((row) =>
    normalizeImportRow(row, mapping, today),
  );
  const [existing, existingBatches, catalog, plan] = await Promise.all([
    loadExistingMedicines(ctx.organization.id),
    loadExistingBatches(ctx.organization.id, branch.id),
    loadCatalogCandidates(normalized),
    getMyPlan(),
  ]);
  if (catalog === null) return { ok: false, errorCode: "catalogUnavailable" };

  const rows = classifyImportRows(
    normalized,
    existing,
    existingBatches,
    catalog,
  );
  const summary = summarizeImport(rows);
  const planCheck = checkImportPlanLimit(
    existing.length,
    summary.newMedicines,
    PLANS[plan].maxMedicines,
  );
  const purchasePriceHidden = !canPerform(ctx.membership.role, "cost.view");
  const previewRows = purchasePriceHidden
    ? rows.map((row) => ({ ...row, purchasePrice: "0.00" }))
    : rows;

  const preview: MedicineImportPreview = {
    fileName: file.name,
    headers: parsed.headers,
    mapping,
    rows: previewRows,
    summary,
    plan: planCheck,
    branchName: branch.name,
    purchasePriceHidden,
    ignoredEmptyRows: parsed.ignoredEmptyRows,
  };
  return {
    ok: true,
    prepared: {
      organizationId: ctx.organization.id,
      branchId: branch.id,
      branchName: branch.name,
      fileName: file.name,
      headers: parsed.headers,
      mapping,
      rows,
      preview,
    },
  };
}

/**
 * Write a prepared import. Plan-limit overflow stops everything
 * before the first write. Otherwise rows are independent: a failed
 * row is reported and the rest still import, and re-running the same
 * file afterwards only retries what is missing (dedupe rule in
 * classifyImportRows + the batch unique constraint).
 */
export async function commitMedicineImport(
  prepared: PreparedMedicineImport,
): Promise<
  | { ok: true; result: MedicineImportResult }
  | { ok: false; errorCode: ImportErrorCode; preview: MedicineImportPreview }
> {
  if (prepared.preview.plan.exceeded) {
    return { ok: false, errorCode: "planLimit", preview: prepared.preview };
  }
  const supabase = await createClient();
  const plannedIds = new Map<string, string>();
  const failedPlanned = new Set<string>();
  const result: MedicineImportResult = {
    createdMedicines: 0,
    addedBatches: 0,
    skippedRows: 0,
    failedRows: [],
  };

  for (const row of prepared.rows) {
    if (row.action === "skip" || row.action === "invalid") {
      result.skippedRows += 1;
      continue;
    }

    let medicineId = row.existingMedicineId;
    if (
      row.action === "create_medicine" ||
      row.action === "create_medicine_and_batch"
    ) {
      const key = row.plannedMedicineKey ?? `row:${row.rowNumber}`;
      if (failedPlanned.has(key)) {
        result.failedRows.push({
          rowNumber: row.rowNumber,
          message: "The medicine could not be created.",
        });
        continue;
      }
      const { data, error } = await supabase
        .from("medicines")
        .insert({
          organization_id: prepared.organizationId,
          brand_name: row.resolved.brandName,
          generic_name: row.resolved.genericName,
          strength: row.resolved.strength,
          dosage_form: row.resolved.dosageForm,
          manufacturer: row.resolved.manufacturer,
          barcode: row.resolved.barcode,
          pack_size:
            row.resolved.packSize ?? defaultPackSize(row.resolved.dosageForm),
          unit: row.resolved.unit,
          data_source: row.catalogId ? "catalog" : "manual",
          ...(row.catalogId
            ? { last_verified_at: todayDhakaISO() }
            : {}),
        })
        .select("id")
        .single();
      if (error || !data) {
        failedPlanned.add(key);
        result.failedRows.push({
          rowNumber: row.rowNumber,
          message:
            error && error.message.length <= 200
              ? error.message
              : "The medicine could not be created.",
        });
        continue;
      }
      medicineId = data.id;
      plannedIds.set(key, data.id);
      result.createdMedicines += 1;
    } else if (row.plannedMedicineKey) {
      medicineId = plannedIds.get(row.plannedMedicineKey) ?? null;
      if (!medicineId) {
        result.failedRows.push({
          rowNumber: row.rowNumber,
          message: "The medicine could not be created.",
        });
        continue;
      }
    }

    if (
      row.action === "create_medicine_and_batch" ||
      row.action === "add_batch"
    ) {
      if (!medicineId || !row.batchNo || !row.expiryDate || !row.sellingPrice) {
        result.failedRows.push({
          rowNumber: row.rowNumber,
          message: "The batch details are incomplete.",
        });
        continue;
      }
      const { error } = await supabase.rpc("add_batch", {
        p_organization_id: prepared.organizationId,
        p_branch_id: prepared.branchId,
        p_medicine_id: medicineId,
        p_batch_no: row.batchNo,
        p_expiry_date: row.expiryDate,
        // Decimal strings: PostgREST casts them to NUMERIC exactly,
        // so no binary float ever touches a stored price.
        p_purchase_price: row.purchasePrice as unknown as number,
        p_selling_price: row.sellingPrice as unknown as number,
        p_quantity: row.quantity,
      });
      if (error) {
        if (
          error.message.includes("inventory_batches_unique_batch") ||
          error.message.includes("duplicate key")
        ) {
          // Already there (re-import / concurrent import): a skip,
          // never a second helping of stock.
          result.skippedRows += 1;
        } else {
          result.failedRows.push({
            rowNumber: row.rowNumber,
            message:
              error.message.length <= 200
                ? error.message
                : "The batch could not be added.",
          });
        }
        continue;
      }
      result.addedBatches += 1;
    }
  }

  return { ok: true, result };
}
