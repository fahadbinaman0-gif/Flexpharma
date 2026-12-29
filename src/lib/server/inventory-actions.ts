"use server";

import { revalidatePath } from "next/cache";
import {
  fail,
  mapDbError,
  planLimitMax,
  type ErrorCode,
} from "@/lib/server/error-mapping";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  adjustmentSchema,
  batchPriceSchema,
  batchPricesUpdateSchema,
  batchSchema,
  medicineSchema,
} from "@/lib/validation/inventory";
import {
  getMedicine,
  getBatch,
  listBranches,
} from "@/lib/server/inventory";
import {
  findCatalogMedicineId,
  getCatalogEntry,
  listMedicineKeys,
} from "@/lib/server/catalog";
import { canPerformForOrg } from "@/lib/server/module-access";
import {
  barcodesMatch,
  isPlausibleBarcode,
  normalizeBarcode,
} from "@/lib/barcode";
import { checkMedicineLimit } from "@/lib/server/plan-limits";
import { getServerDictionary } from "@/lib/i18n/server";
import { canPerform } from "@/lib/server/permissions";
import {
  AuthError,
  getCurrentRole,
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";
import type { MedicineRow } from "@/lib/supabase/database.types";
import { defaultPackSize } from "@/lib/strip-pricing";

/**
 * Phase 3 Server Actions: medicines, batches, stock adjustments and
 * the clearly-marked DEMO seed. Every action re-validates input with
 * Zod, resolves the organization from the authenticated membership,
 * and enforces the Owner/Manager role server-side — the browser never
 * decides organization_id, role or price.
 *
 * Money: prices are stored as PostgreSQL NUMERIC via the RPCs; the
 * server never does floating-point money maths.
 */

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
}


export async function createMedicineAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("medicines.manage");
  await requireUsableSubscription();
  const parsed = medicineSchema.safeParse({
    brandName: formData.get("brandName"),
    genericName: formData.get("genericName"),
    strength: formData.get("strength"),
    dosageForm: formData.get("dosageForm"),
    manufacturer: formData.get("manufacturer"),
    barcode: formData.get("barcode"),
    packSize: formData.get("packSize"),
    unit: formData.get("unit"),
    minStock: formData.get("minStock"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const limitError = await checkMedicineLimit();
  if (limitError) {
    const max = planLimitMax(limitError);
    return max === undefined
      ? fail("planLimit", { upgradeLink: true })
      : fail("planLimitMedicines", { params: { max }, upgradeLink: true });
  }
  const supabase = await createClient();
  const { data: createdRows, error } = await supabase.from("medicines").insert({
    organization_id: ctx.organization.id,
    brand_name: parsed.data.brandName,
    generic_name: parsed.data.genericName ?? null,
    strength: parsed.data.strength ?? null,
    dosage_form: parsed.data.dosageForm ?? null,
    manufacturer: parsed.data.manufacturer ?? null,
    barcode: parsed.data.barcode ?? null,
    pack_size: parsed.data.packSize ?? null,
    unit: parsed.data.unit ?? null,
    min_stock: parsed.data.minStock,
    data_source: "manual",
  }).select("id");
  if (error || !createdRows || createdRows.length === 0) {
    return fail(mapDbError(error, "medicineSaveFailed"));
  }
  revalidatePath("/medicines");
  redirectWithToast("/medicines");
}

export async function updateMedicineAction(
  medicineId: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("medicines.manage");
  await requireUsableSubscription();
  const existing = await getMedicine(medicineId);
  if (!existing) {
    return fail("medicineNotFound");
  }
  const parsed = medicineSchema.safeParse({
    brandName: formData.get("brandName"),
    genericName: formData.get("genericName"),
    strength: formData.get("strength"),
    dosageForm: formData.get("dosageForm"),
    manufacturer: formData.get("manufacturer"),
    barcode: formData.get("barcode"),
    packSize: formData.get("packSize"),
    unit: formData.get("unit"),
    minStock: formData.get("minStock"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const supabase = await createClient();
  const { data: updatedRows, error } = await supabase
    .from("medicines")
    .update({
      brand_name: parsed.data.brandName,
      generic_name: parsed.data.genericName ?? null,
      strength: parsed.data.strength ?? null,
      dosage_form: parsed.data.dosageForm ?? null,
      manufacturer: parsed.data.manufacturer ?? null,
      barcode: parsed.data.barcode ?? null,
      pack_size: parsed.data.packSize ?? null,
      unit: parsed.data.unit ?? null,
      min_stock: parsed.data.minStock,
    })
    .eq("id", medicineId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !updatedRows || updatedRows.length === 0) {
    return fail(
      error ? mapDbError(error, "medicineSaveFailed") : "medicineNotFound",
    );
  }
  revalidatePath("/medicines");
  revalidatePath(`/medicines/${medicineId}`);
  redirectWithToast(`/medicines/${medicineId}`);
}

export async function deactivateMedicineAction(
  medicineId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("medicines.manage");
  await requireUsableSubscription();
  const existing = await getMedicine(medicineId);
  if (!existing) {
    return fail("medicineNotFound");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicines")
    .update({ is_active: false })
    .eq("id", medicineId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(
      error
        ? mapDbError(error, "medicineDeactivateFailed")
        : "medicineNotFound",
    );
  }
  revalidatePath("/medicines");
  redirectWithToast("/medicines");
}

export async function addBatchAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const parsed = batchSchema.safeParse({
    medicineId: formData.get("medicineId"),
    branchId: formData.get("branchId"),
    batchNo: formData.get("batchNo"),
    expiryDate: formData.get("expiryDate"),
    purchasePrice: formData.get("purchasePrice"),
    sellingPrice: formData.get("sellingPrice"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  // The branch and the medicine must both belong to this pharmacy.
  await verifyBranchOwnership(parsed.data.branchId);
  const medicine = await getMedicine(parsed.data.medicineId);
  if (!medicine) {
    return fail("medicineNotFound");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_batch", {
    p_organization_id: ctx.organization.id,
    p_branch_id: parsed.data.branchId,
    p_medicine_id: parsed.data.medicineId,
    p_batch_no: parsed.data.batchNo,
    p_expiry_date: parsed.data.expiryDate,
    p_purchase_price: parsed.data.purchasePrice,
    p_selling_price: parsed.data.sellingPrice,
    p_quantity: parsed.data.quantity,
  });
  if (error) {
    return fail(mapDbError(error, "batchAddFailed"));
  }
  revalidatePath("/inventory");
  revalidatePath(`/medicines/${parsed.data.medicineId}`);
  redirectWithToast("/inventory");
}

/**
 * Last selling price of a medicine (user, 2026-12-08): when the
 * catalog has no price, the Add stock dialog pre-fills the selling
 * price from the pharmacy's own latest batch of the same medicine,
 * so the shopkeeper only changes it when the market price moved.
 * Returns null when the medicine was never stocked. Read-only, but
 * still behind the inventory permission — the dialog only opens
 * for people who may add stock.
 */
export async function getLastSellingPriceAction({
  medicineId,
  catalogId,
}: {
  medicineId?: string;
  catalogId?: string;
}): Promise<number | null> {
  if (!isSupabaseConfigured()) return null;
  const ctx = await requirePermission("inventory.manage");
  let resolvedId: string | null = null;
  if (typeof medicineId === "string" && medicineId !== "") {
    const medicine = await getMedicine(medicineId);
    if (!medicine) return null;
    resolvedId = medicine.id;
  } else if (typeof catalogId === "string" && catalogId !== "") {
    const entry = await getCatalogEntry(catalogId);
    if (!entry) return null;
    const keys = await listMedicineKeys();
    resolvedId = findCatalogMedicineId(entry, keys);
  }
  if (!resolvedId) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_batches_masked")
    .select("selling_price")
    .eq("organization_id", ctx.organization.id)
    .eq("medicine_id", resolvedId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data.selling_price;
}

/**
 * Quick add to stock (2026-12-03): one tap on a catalog row — POS,
 * catalog or Directory — and the medicine lands in stock with the
 * batch from this form. When the catalog row is not in the pharmacy
 * yet it is copied in first (same insert as
 * addCatalogMedicineAction, same plan limit); when it is already
 * there the existing medicine is reused, never duplicated. Adding
 * stock needs the Inventory switch; copying a new medicine in needs
 * the Medicines switch too — a Staff member with Inventory ON but
 * Medicines OFF can stock medicines the pharmacy already has, and
 * gets a plain error (not a crash) for a brand-new one. No redirect:
 * the dialog stays where it was and refreshes the list.
 */
export async function quickAddStockAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();
  // The POS list's out-of-stock rows carry the pharmacy's own
  // medicine id: the medicine already exists, so the batch goes
  // straight onto it — no catalog lookup, no plan-limit check.
  const medicineIdField = formData.get("medicineId");
  let medicineId: string;
  if (typeof medicineIdField === "string" && medicineIdField !== "") {
    const medicine = await getMedicine(medicineIdField);
    if (!medicine) {
      return fail("medicineNotFound");
    }
    medicineId = medicine.id;
  } else {
    const catalogId = String(formData.get("catalogId") ?? "");
    const entry = await getCatalogEntry(catalogId);
    if (!entry) {
      return fail("catalogMedicineNotFound");
    }
    const keys = await listMedicineKeys();
    const found = findCatalogMedicineId(entry, keys);
    if (!found) {
      const canAddMedicine = await canPerformForOrg(
        ctx.organization.id,
        ctx.membership.role,
        "medicines.manage",
      );
      if (!canAddMedicine) {
        return fail("askOwnerAddMedicine");
      }
      const limitError = await checkMedicineLimit();
      if (limitError) {
        const max = planLimitMax(limitError);
        return max === undefined
          ? fail("planLimit", { upgradeLink: true })
          : fail("planLimitMedicines", { params: { max }, upgradeLink: true });
      }
      const { data, error } = await supabase
        .from("medicines")
        .insert({
          organization_id: ctx.organization.id,
          brand_name: entry.brand_name,
          generic_name: entry.generic_name,
          strength: entry.strength,
          dosage_form: entry.dosage_form,
          manufacturer: entry.manufacturer,
          pack_size: defaultPackSize(entry.dosage_form),
          data_source: "catalog",
          last_verified_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error || !data) {
        return fail("medicineAddFailed");
      }
      medicineId = data.id;
    } else {
      medicineId = found;
    }
  }
  let branchId = String(formData.get("branchId") ?? "").trim();
  if (branchId === "") {
    // No branch context (catalog / Directory): the default branch
    // (listBranches orders the default first).
    const branches = await listBranches();
    branchId = branches[0]?.id ?? "";
  }
  const parsed = batchSchema.safeParse({
    medicineId,
    branchId,
    batchNo: formData.get("batchNo"),
    expiryDate: formData.get("expiryDate"),
    purchasePrice: formData.get("purchasePrice"),
    sellingPrice: formData.get("sellingPrice"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  await verifyBranchOwnership(parsed.data.branchId);
  const { error } = await supabase.rpc("add_batch", {
    p_organization_id: ctx.organization.id,
    p_branch_id: parsed.data.branchId,
    p_medicine_id: parsed.data.medicineId,
    p_batch_no: parsed.data.batchNo,
    p_expiry_date: parsed.data.expiryDate,
    p_purchase_price: parsed.data.purchasePrice,
    p_selling_price: parsed.data.sellingPrice,
    p_quantity: parsed.data.quantity,
  });
  if (error) {
    return fail(mapDbError(error, "batchAddFailed"));
  }
  // Camera-scanned box barcode (2026-12-12): saved onto the
  // medicine only when it has none yet — a saved barcode is never
  // overwritten from here. A barcode that already belongs to
  // another medicine (unique index per pharmacy) does not undo
  // the stock add; it comes back as a message instead.
  let message: string | undefined;
  const scannedBarcode = String(formData.get("barcode") ?? "").trim();
  if (scannedBarcode !== "" && isPlausibleBarcode(scannedBarcode)) {
    const { data: current } = await supabase
      .from("medicines")
      .select("barcode")
      .eq("id", medicineId)
      .eq("organization_id", ctx.organization.id)
      .maybeSingle();
    if (!current?.barcode || current.barcode.trim() === "") {
      const { error: barcodeError } = await supabase
        .from("medicines")
        .update({ barcode: scannedBarcode })
        .eq("id", medicineId)
        .eq("organization_id", ctx.organization.id);
      if (barcodeError) {
        const dict = await getServerDictionary();
        message = dict.barcode.barcodeConflict;
      }
    }
  }
  revalidatePath("/pos");
  revalidatePath("/inventory");
  revalidatePath("/medicines");
  return { ok: true, message };
}

/**
 * Link a scanned box barcode to one of the pharmacy's medicines
 * (POS "barcode not linked yet" dialog, 2026-12-12). The counter
 * picked the medicine deliberately, so a different saved barcode
 * is replaced — the dialog warns about that before the tap. A
 * barcode that already belongs to ANOTHER medicine hits the
 * per-pharmacy unique index and comes back as a clear message,
 * never a raw database error. Medicines module permission is
 * enforced here; the dialog only offers the action to roles the
 * Owner's switch allows.
 */
export async function linkBarcodeToMedicineAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  let ctx;
  try {
    ctx = await requirePermission("medicines.manage");
    await requireUsableSubscription();
  } catch (error) {
    if (error instanceof AuthError) {
      return fail("barcodeLinkNoPermission");
    }
    throw error;
  }
  const medicineId = String(formData.get("medicineId") ?? "");
  const barcode = normalizeBarcode(String(formData.get("barcode") ?? ""));
  if (medicineId === "" || !isPlausibleBarcode(barcode)) {
    return fail("barcodeLinkFailed");
  }
  const medicine = await getMedicine(medicineId);
  if (!medicine) {
    return fail("barcodeLinkFailed");
  }
  if (barcodesMatch(medicine.barcode, barcode)) {
    return { ok: true };
  }
  const supabase = await createClient();
  const { data: linkedRows, error } = await supabase
    .from("medicines")
    .update({ barcode })
    .eq("id", medicine.id)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !linkedRows || linkedRows.length === 0) {
    return fail(
      error?.code === "23505" ? "barcodeConflict" : "barcodeLinkFailed",
    );
  }
  revalidatePath("/pos");
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  return { ok: true };
}

export type LinkBarcodeFromCatalogResult =
  | { ok: true; medicine: MedicineRow; retailPrice: number | null }
  | { ok: false; error: string; errorCode?: ErrorCode };

/**
 * Link a scanned barcode via the DGDA catalogue (POS dialog,
 * 2026-12-12): the box's medicine is not in the pharmacy yet, so
 * the counter picks the catalogue row instead. The row is copied
 * in exactly as addCatalogMedicineAction does — same fields, same
 * plan medicine limit — with the scanned barcode saved on it in
 * the same insert, so a barcode that already belongs to another
 * medicine fails the whole insert on the unique index and nothing
 * half-created is left behind. When the catalogue row is already
 * in the pharmacy (same brand + generic + strength + form +
 * maker, the quick-add rule) the existing medicine is reused and
 * only its barcode is set — never a duplicate. The caller opens
 * Add stock for the returned medicine; retailPrice is the
 * catalogue reference price for pre-filling the selling price.
 */
export async function linkBarcodeFromCatalogAction(
  formData: FormData,
): Promise<LinkBarcodeFromCatalogResult> {
  if (!isSupabaseConfigured()) {
    return fail("notConfigured");
  }
  let ctx;
  try {
    ctx = await requirePermission("medicines.manage");
    await requireUsableSubscription();
  } catch (error) {
    if (error instanceof AuthError) {
      return fail("barcodeLinkNoPermission");
    }
    throw error;
  }
  const catalogId = String(formData.get("catalogId") ?? "");
  const barcode = normalizeBarcode(String(formData.get("barcode") ?? ""));
  if (catalogId === "" || !isPlausibleBarcode(barcode)) {
    return fail("barcodeLinkFailed");
  }
  const entry = await getCatalogEntry(catalogId);
  if (!entry) {
    return fail("barcodeLinkFailed");
  }
  const supabase = await createClient();
  const keys = await listMedicineKeys();
  const existingId = findCatalogMedicineId(entry, keys);
  if (existingId) {
    const medicine = await getMedicine(existingId);
    if (!medicine) {
      return fail("barcodeLinkFailed");
    }
    if (!barcodesMatch(medicine.barcode, barcode)) {
      const { data: linkedRows, error } = await supabase
        .from("medicines")
        .update({ barcode })
        .eq("id", medicine.id)
        .eq("organization_id", ctx.organization.id)
        .select("id");
      if (error || !linkedRows || linkedRows.length === 0) {
        return fail(
          error?.code === "23505" ? "barcodeConflict" : "barcodeLinkFailed",
        );
      }
    }
    revalidatePath("/pos");
    revalidatePath("/medicines");
    revalidatePath("/inventory");
    return {
      ok: true,
      medicine: { ...medicine, barcode },
      retailPrice: entry.retail_price,
    };
  }
  const limitError = await checkMedicineLimit();
  if (limitError) {
    const max = planLimitMax(limitError);
    return max === undefined
      ? fail("planLimit", { upgradeLink: true })
      : fail("planLimitMedicines", { params: { max }, upgradeLink: true });
  }
  const { data, error } = await supabase
    .from("medicines")
    .insert({
      organization_id: ctx.organization.id,
      brand_name: entry.brand_name,
      generic_name: entry.generic_name,
      strength: entry.strength,
      dosage_form: entry.dosage_form,
      manufacturer: entry.manufacturer,
      pack_size: defaultPackSize(entry.dosage_form),
      barcode,
      data_source: "catalog",
      last_verified_at: new Date().toISOString(),
    })
    .select("*")
    .single();
  if (error || !data) {
    return fail(error?.code === "23505" ? "barcodeConflict" : "barcodeLinkFailed");
  }
  revalidatePath("/pos");
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  return {
    ok: true,
    medicine: data as MedicineRow,
    retailPrice: entry.retail_price,
  };
}

export async function adjustStockAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const parsed = adjustmentSchema.safeParse({
    batchId: formData.get("batchId"),
    type: formData.get("type"),
    quantity: formData.get("quantity"),
    reason: formData.get("reason"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const batch = await getBatch(parsed.data.batchId);
  if (!batch) {
    return fail("batchNotFound");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_batch_id: parsed.data.batchId,
    p_type: parsed.data.type,
    p_quantity: parsed.data.quantity,
    p_note: parsed.data.note ?? null,
    p_reason: parsed.data.reason,
  });
  if (error) {
    return fail(mapDbError(error, "stockAdjustFailed"));
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${parsed.data.batchId}`);
  redirectWithToast(`/inventory/${parsed.data.batchId}`);
}

/**
 * Change a batch's selling price — the price POS charges for that
 * batch. A batch added without a price shows ৳0.00 at POS; this is
 * how its price is set afterwards. Owner / Manager only. The price
 * is read at sale time, so this only affects future sales — past
 * invoices never change. A price of 0 is not accepted.
 */
export async function updateBatchPriceAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const parsed = batchPriceSchema.safeParse({
    batchId: formData.get("batchId"),
    sellingPrice: formData.get("sellingPrice"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const batch = await getBatch(parsed.data.batchId);
  if (!batch) {
    return fail("batchNotFound");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_batches")
    .update({ selling_price: parsed.data.sellingPrice })
    .eq("id", parsed.data.batchId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(
      error ? mapDbError(error, "sellingPriceSaveFailed") : "batchNotFound",
    );
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${parsed.data.batchId}`);
  redirectWithToast(`/inventory/${parsed.data.batchId}`);
}

/** One batch for the POS edit dialog — plain JSON the client can use. */
export type PosBatchRow = {
  id: string;
  batchNo: string;
  expiryDate: string;
  /**
   * Null when the batch has no recorded purchase price — or when
   * the caller's role may not see cost (Feature 8): the dialog
   * then edits selling prices only.
   */
  purchasePrice: number | null;
  sellingPrice: number;
  quantityOnHand: number;
};

/**
 * Batches of one medicine for the POS edit dialog. Read-only; the
 * write goes through updatePosMedicineAction. An unknown medicine
 * returns an empty list. Cost visibility (Feature 8): the purchase
 * price is stripped server-side for roles without cost.view, so
 * the dialog payload can never carry a cost to a staff or manager
 * browser, however the action is called.
 */
export async function listBatchesForMedicineAction(
  medicineId: string,
): Promise<PosBatchRow[]> {
  if (!isSupabaseConfigured()) return [];
  // One query for this medicine's batches only (was: load EVERY
  // batch in the pharmacy, then filter) + role in parallel.
  const [medicine, role] = await Promise.all([
    getMedicine(medicineId),
    getCurrentRole(),
  ]);
  if (!medicine) return [];
  const canViewCost = canPerform(role, "cost.view");
  const supabase = await createClient();
  // Masked view (migration 0055): purchase_price is null for
  // non-owners in the database itself; the strip below is belt
  // and braces for the payload shape.
  const query = () =>
    supabase
      .from("inventory_batches_masked")
      .select("id, batch_no, expiry_date, purchase_price, selling_price, quantity_on_hand")
      .eq("organization_id", medicine.organization_id)
      .eq("medicine_id", medicineId)
      .order("expiry_date", { ascending: true });
  const filtered = await query().is("removed_at", null);
  const { data, error } = filtered.error ? await query() : filtered;
  if (error || !data) return [];
  return (data as {
    id: string; batch_no: string; expiry_date: string;
    purchase_price: number | string | null; selling_price: number | string;
    quantity_on_hand: number;
  }[]).map((b) => ({
    id: b.id,
    batchNo: b.batch_no,
    expiryDate: b.expiry_date,
    purchasePrice:
      canViewCost && b.purchase_price !== null
        ? Number(b.purchase_price)
        : null,
    sellingPrice: Number(b.selling_price),
    quantityOnHand: b.quantity_on_hand,
  }));
}

/**
 * Edit a medicine and its batches from the POS counter — the
 * medicine's own details plus each batch's purchase and selling
 * prices. Unlike the page forms this does NOT redirect: the dialog
 * stays on POS and shows "Saved", and the counter list refreshes.
 * Each section needs its own permission (medicines.manage for the
 * medicine, inventory.manage for the batch prices); a section the
 * caller may not change is refused, the other still saves. Nothing
 * is written until every submitted part validates. Cost visibility
 * (Feature 8): the purchase price is written only for roles with
 * cost.view — anyone else changes the selling price alone and the
 * recorded purchase price stands.
 */
export type PosMedicineSaveResult =
  | {
      ok: true;
      /** Updated medicine row (or the current row when unchanged). */
      medicine: MedicineRow;
      /** Updated batches, so POS refreshes locally — no page refetch. */
      batches: PosBatchRow[];
    }
  | { ok: false; error: string; errorCode?: ErrorCode };

export async function updatePosMedicineAction(
  formData: FormData,
): Promise<PosMedicineSaveResult> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  const medicineId = formData.get("medicineId");
  if (typeof medicineId !== "string") {
    return fail("chooseMedicine");
  }
  const hasMedicineFields = formData.has("brandName");
  const batchIds = [...formData.keys()]
    .map((key) => /^batch-(.+)-sellingPrice$/.exec(key)?.[1])
    .filter((id): id is string => Boolean(id));
  if (!hasMedicineFields && batchIds.length === 0) {
    return fail("nothingToSave");
  }
  // Validate everything that needs no database FIRST, so a bad
  // form costs zero round trips (save speed, owner 2026-12-20).
  const parsedMedicine = hasMedicineFields
    ? medicineSchema.safeParse({
        brandName: formData.get("brandName"),
        genericName: formData.get("genericName"),
        strength: formData.get("strength"),
        dosageForm: formData.get("dosageForm"),
        manufacturer: formData.get("manufacturer"),
        barcode: formData.get("barcode"),
        packSize: formData.get("packSize"),
        unit: formData.get("unit"),
        minStock: formData.get("minStock"),
      })
    : null;
  if (parsedMedicine && !parsedMedicine.success) {
    return fail("checkMedicineDetails");
  }
  const parsedBatchInputs: {
    batchId: string;
    sellingPrice: number;
    purchasePrice?: number;
    quantity?: number;
    expiryDate?: string;
  }[] = [];
  for (const batchId of batchIds) {
    const parsed = batchPricesUpdateSchema.safeParse({
      batchId,
      sellingPrice: formData.get(`batch-${batchId}-sellingPrice`),
      purchasePrice: formData.get(`batch-${batchId}-purchasePrice`) ?? undefined,
      quantity: formData.get(`batch-${batchId}-quantity`) ?? undefined,
      expiryDate: formData.get(`batch-${batchId}-expiryDate`) ?? undefined,
    });
    if (!parsed.success) {
      return fail("checkBatches");
    }
    parsedBatchInputs.push(parsed.data);
  }
  const need = async (permission: "medicines.manage" | "inventory.manage") => {
    try {
      return await requirePermission(permission);
    } catch (error) {
      if (error instanceof AuthError) return null;
      throw error;
    }
  };
  // One parallel stage: both permission checks, the subscription
  // guard and the medicine read share the cached user/membership,
  // so the counter waits for the slowest single trip, not the sum
  // (previously sequential: medicine → permission → permission →
  // subscription → one getBatch per batch → writes one by one).
  const [medicineCtx, inventoryCtx, subscriptionOk, medicine] =
    await Promise.all([
      hasMedicineFields ? need("medicines.manage") : Promise.resolve(null),
      batchIds.length > 0 ? need("inventory.manage") : Promise.resolve(null),
      requireUsableSubscription().then(
        () => true,
        (error: unknown) => {
          if (error instanceof AuthError) return false;
          throw error;
        },
      ),
      getMedicine(medicineId),
    ]);
  if (!medicine) {
    return fail("medicineNotFound");
  }
  if (hasMedicineFields && !medicineCtx) {
    return fail("noPermissionEditMedicines");
  }
  if (batchIds.length > 0 && !inventoryCtx) {
    return fail("noPermissionBatchPrices");
  }
  if (!subscriptionOk) {
    return fail("subscriptionLocked");
  }
  const orgId = (medicineCtx ?? inventoryCtx)!.organization.id;
  const supabase = await createClient();
  // All batches in ONE query (was one getBatch round trip each).
  type BatchRow = {
    id: string;
    batch_no: string;
    expiry_date: string;
    purchase_price: number | string | null;
    selling_price: number | string;
    quantity_on_hand: number;
    removed_at: string | null;
  };
  let currentBatches: BatchRow[] = [];
  if (batchIds.length > 0) {
    const { data, error } = await supabase
      .from("inventory_batches_masked")
      .select("id, batch_no, expiry_date, purchase_price, selling_price, quantity_on_hand, removed_at")
      .eq("organization_id", orgId)
      .eq("medicine_id", medicineId)
      .in("id", batchIds);
    if (error || !data || data.length !== batchIds.length) {
      return fail("batchNotFound");
    }
    currentBatches = data as BatchRow[];
    if (currentBatches.some((b) => b.removed_at)) {
      return fail("batchNotFound");
    }
  }
  const currentById = new Map(currentBatches.map((b) => [b.id, b]));
  // Cost visibility (Feature 8) checked BEFORE any write.
  const canChangeCost = inventoryCtx
    ? canPerform(inventoryCtx.membership.role, "cost.view")
    : false;
  if (
    canChangeCost &&
    parsedBatchInputs.some((b) => b.purchasePrice === undefined)
  ) {
    return fail("checkBatchPrices");
  }
  // Only changed rows are written — an untouched save writes
  // nothing, and editing one price no longer rewrites every batch.
  const writes: PromiseLike<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>[] = [];
  let updatedMedicine = medicine;
  if (parsedMedicine && medicineCtx) {
    const next = {
      brand_name: parsedMedicine.data.brandName,
      generic_name: parsedMedicine.data.genericName ?? null,
      strength: parsedMedicine.data.strength ?? null,
      dosage_form: parsedMedicine.data.dosageForm ?? null,
      manufacturer: parsedMedicine.data.manufacturer ?? null,
      barcode: parsedMedicine.data.barcode ?? null,
      pack_size: parsedMedicine.data.packSize ?? null,
      unit: parsedMedicine.data.unit ?? null,
      min_stock: parsedMedicine.data.minStock,
    };
    const changed = (
      Object.keys(next) as (keyof typeof next)[]
    ).some((key) => (medicine[key] ?? null) !== next[key]);
    if (changed) {
      updatedMedicine = { ...medicine, ...next };
      writes.push(
        supabase
          .from("medicines")
          .update(next)
          .eq("id", medicineId)
          .eq("organization_id", orgId)
          .select("id"),
      );
    }
  }
  for (const batch of parsedBatchInputs) {
    const current = currentById.get(batch.batchId)!;
    const patch: {
      selling_price?: number;
      expiry_date?: string;
    } = {};
    if (Number(current.selling_price) !== batch.sellingPrice) {
      patch.selling_price = batch.sellingPrice;
    }
    if (batch.expiryDate && current.expiry_date !== batch.expiryDate) {
      patch.expiry_date = batch.expiryDate;
    }
    if (Object.keys(patch).length > 0) {
      writes.push(
        supabase
          .from("inventory_batches")
          .update(patch)
          .eq("id", batch.batchId)
          .eq("organization_id", orgId)
          .select("id"),
      );
    }
    // Cost writes go through the owner-only RPC (migration 0055
    // revokes direct purchase_price writes).
    if (
      canChangeCost &&
      batch.purchasePrice !== undefined &&
      Number(current.purchase_price ?? NaN) !== batch.purchasePrice
    ) {
      writes.push(
        supabase.rpc("update_batch_cost", {
          p_batch_id: batch.batchId,
          p_purchase_price: batch.purchasePrice,
        }),
      );
    }
    // Quantity edit goes through the stock ledger (adjust_stock),
    // never a direct quantity_on_hand write — the movement is the
    // audit record, reason count_correction.
    if (
      batch.quantity !== undefined &&
      batch.quantity !== current.quantity_on_hand
    ) {
      const delta = batch.quantity - current.quantity_on_hand;
      writes.push(
        supabase.rpc("adjust_stock", {
          p_batch_id: batch.batchId,
          p_type: delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
          p_quantity: Math.abs(delta),
          p_note: "Batch quantity edited",
          p_reason: "count_correction",
        }),
      );
    }
  }
  // All writes in parallel — one stage, however many batches.
  const results = await Promise.all(writes);
  const failed = results.find(
    (r) => r.error || (Array.isArray(r.data) && r.data.length === 0),
  );
  if (failed) {
    return fail(
      failed.error
        ? mapDbError(failed.error, "medicineSaveFailed")
        : "notFound",
    );
  }
  // POS updates from the returned rows; only /pos revalidates so
  // the next navigation is fresh (inventory/medicines are dynamic
  // pages and re-read on visit anyway).
  revalidatePath("/pos");
  return {
    ok: true,
    medicine: updatedMedicine,
    batches: parsedBatchInputs.map((batch) => {
      const current = currentById.get(batch.batchId)!;
      return {
        id: batch.batchId,
        batchNo: current.batch_no,
        expiryDate: batch.expiryDate ?? current.expiry_date,
        purchasePrice: canChangeCost
          ? (batch.purchasePrice ??
            (current.purchase_price === null
              ? null
              : Number(current.purchase_price)))
          : null,
        sellingPrice: batch.sellingPrice,
        quantityOnHand: batch.quantity ?? current.quantity_on_hand,
      };
    }),
  };
}

/**
 * Remove a batch from the POS edit dialog. The batch row is never
 * deleted — sale/invoice history points at it — instead its stock
 * is cleared through the ledger (ADJUSTMENT_OUT, count_correction)
 * and removed_at is stamped (migration 0053) so it disappears from
 * POS, inventory and this dialog. Past sales never change.
 * Owner/Manager via inventory.manage, same as batch prices.
 */
export async function removeBatchAction(
  batchId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const batch = await getBatch(batchId);
  if (!batch || batch.removed_at) {
    return fail("batchNotFound");
  }
  const supabase = await createClient();
  if (batch.quantity_on_hand > 0) {
    const { error } = await supabase.rpc("adjust_stock", {
      p_batch_id: batchId,
      p_type: "ADJUSTMENT_OUT",
      p_quantity: batch.quantity_on_hand,
      p_note: "Batch removed",
      p_reason: "count_correction",
    });
    if (error) {
      return fail(mapDbError(error, "batchRemoveFailed"));
    }
  }
  // Stamp removed_at (migration 0053). The stock is already 0, so
  // a failed stamp cannot sell — but it must not report success
  // while the batch stays visible.
  const { data: removedRows, error: removeError } = await supabase
    .from("inventory_batches")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", batchId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (removeError || !removedRows || removedRows.length === 0) {
    return fail(
      removeError
        ? mapDbError(removeError, "batchRemoveFailed")
        : "batchNotFound",
    );
  }
  revalidatePath("/pos");
  revalidatePath("/inventory");
  revalidatePath("/medicines");
  return { ok: true };
}

export async function removeDemoDataAction(): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_demo_data", {
    p_organization_id: ctx.organization.id,
  });
  if (error) {
    // A sale or purchase that mixes demo and real medicines is never
    // deleted by remove_demo_data (real records are never silently
    // removed — migration 0013), so its items still reference the
    // demo batch and the delete fails on the foreign key. The raw
    // Postgres message means nothing to a pharmacy owner, so
    // translate it into plain words, in the user's language.
    if (
      error.message.includes("foreign key") ||
      error.message.includes("sale_items") ||
      error.message.includes("purchase_items")
    ) {
      return fail("demoBlocked");
    }
    return fail(mapDbError(error, "demoRemoveFailed"));
  }
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  redirectWithToast("/inventory");
}

/**
 * Form-action wrappers: a form's `action` prop must be a direct Server
 * Action reference returning void. Inline `action={async () => {...}}`
 * wrappers are not recognised as Server Actions in this Next.js version
 * and the whole page 500s ("Functions cannot be passed directly to
 * Client Components", digest 1929004280, seen live on /medicines
 * 2026-11-29). See tests/unit/form-actions.test.ts.
 */
export async function deactivateMedicineFormAction(
  medicineId: string,
): Promise<void> {
  await deactivateMedicineAction(medicineId);
}
