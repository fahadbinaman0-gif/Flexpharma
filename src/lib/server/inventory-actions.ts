"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  adjustmentSchema,
  batchPriceSchema,
  batchSchema,
  medicineSchema,
} from "@/lib/validation/inventory";
import {
  countDemoMedicines,
  getMedicine,
  getBatch,
} from "@/lib/server/inventory";
import { checkMedicineLimit } from "@/lib/server/plan-limits";
import { getServerDictionary } from "@/lib/i18n/server";
import {
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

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

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

function safeDbError(message: string | undefined, fallback: string): string {
  if (!message || message.length > 200) return fallback;
  return message;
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const limitError = await checkMedicineLimit();
  if (limitError) {
    return { ok: false, error: limitError };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("medicines").insert({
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
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the medicine."),
    };
  }
  revalidatePath("/medicines");
  redirect("/medicines");
}

export async function updateMedicineAction(
  medicineId: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("medicines.manage");
  const existing = await getMedicine(medicineId);
  if (!existing) {
    return { ok: false, error: "Medicine not found in your pharmacy." };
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const { error } = await supabase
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
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the medicine."),
    };
  }
  revalidatePath("/medicines");
  revalidatePath(`/medicines/${medicineId}`);
  redirect(`/medicines/${medicineId}`);
}

export async function deactivateMedicineAction(
  medicineId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("medicines.manage");
  const existing = await getMedicine(medicineId);
  if (!existing) {
    return { ok: false, error: "Medicine not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("medicines")
    .update({ is_active: false })
    .eq("id", medicineId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not deactivate the medicine."),
    };
  }
  revalidatePath("/medicines");
  redirect("/medicines");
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  // The branch and the medicine must both belong to this pharmacy.
  await verifyBranchOwnership(parsed.data.branchId);
  const medicine = await getMedicine(parsed.data.medicineId);
  if (!medicine) {
    return { ok: false, error: "Medicine not found in your pharmacy." };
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
    return {
      ok: false,
      error: safeDbError(error.message, "Could not add the batch."),
    };
  }
  revalidatePath("/inventory");
  revalidatePath(`/medicines/${parsed.data.medicineId}`);
  redirect("/inventory");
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
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const batch = await getBatch(parsed.data.batchId);
  if (!batch) {
    return { ok: false, error: "Batch not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_batch_id: parsed.data.batchId,
    p_type: parsed.data.type,
    p_quantity: parsed.data.quantity,
    p_note: parsed.data.note ?? null,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not adjust the stock."),
    };
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${parsed.data.batchId}`);
  redirect(`/inventory/${parsed.data.batchId}`);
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const batch = await getBatch(parsed.data.batchId);
  if (!batch) {
    return { ok: false, error: "Batch not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("inventory_batches")
    .update({ selling_price: parsed.data.sellingPrice })
    .eq("id", parsed.data.batchId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the selling price."),
    };
  }
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${parsed.data.batchId}`);
  redirect(`/inventory/${parsed.data.batchId}`);
}

/**
 * DEMO seed: three clearly-marked example medicines with one batch
 * each, so a new pharmacy can see the screens working before entering
 * real data. Every name starts with "DEMO — " and data_source is
 * 'demo'. Real medicine data is never invented: these rows are
 * examples only, and removeDemoDataAction deletes them.
 */
const DEMO_MEDICINES = [
  {
    brandName: "DEMO — Paracetamol 500",
    genericName: "Paracetamol",
    strength: "500mg",
    dosageForm: "Tablet",
    manufacturer: "Demo Pharma Ltd.",
    packSize: "10 tablets",
    unit: "tablet",
    batchNo: "DEMO-001",
    purchasePrice: 25,
    sellingPrice: 30,
    quantity: 100,
  },
  {
    brandName: "DEMO — Amoxicillin 250",
    genericName: "Amoxicillin",
    strength: "250mg",
    dosageForm: "Capsule",
    manufacturer: "Demo Pharma Ltd.",
    packSize: "10 capsules",
    unit: "capsule",
    batchNo: "DEMO-002",
    purchasePrice: 80,
    sellingPrice: 100,
    quantity: 50,
  },
  {
    brandName: "DEMO — ORS Saline",
    genericName: "Oral Rehydration Salts",
    strength: "20.5g",
    dosageForm: "Powder",
    manufacturer: "Demo Pharma Ltd.",
    packSize: "1 sachet",
    unit: "sachet",
    batchNo: "DEMO-003",
    purchasePrice: 18,
    sellingPrice: 22,
    quantity: 200,
  },
];

export async function seedDemoDataAction(): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  const t = await getServerDictionary();
  // Guard: seeding twice duplicates every demo medicine (seen live
  // 2026-11-29 — one tap produced 4 copies of each). Refuse when any
  // demo row already exists; remove the demo data first to re-seed.
  if ((await countDemoMedicines()) > 0) {
    return {
      ok: false,
      error: t.inventory.demoLoaded,
    };
  }
  const supabase = await createClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id")
    .eq("organization_id", ctx.organization.id)
    .eq("is_default", true)
    .limit(1);
  const branchId = branches?.[0]?.id;
  if (!branchId) {
    return { ok: false, error: t.inventory.noBranch };
  }
  const expiry = new Date();
  expiry.setFullYear(expiry.getFullYear() + 1);
  const expiryDate = expiry.toISOString().slice(0, 10);
  for (const demo of DEMO_MEDICINES) {
    const { data: medicine, error: medError } = await supabase
      .from("medicines")
      .insert({
        organization_id: ctx.organization.id,
        brand_name: demo.brandName,
        generic_name: demo.genericName,
        strength: demo.strength,
        dosage_form: demo.dosageForm,
        manufacturer: demo.manufacturer,
        pack_size: demo.packSize,
        unit: demo.unit,
        data_source: "demo",
      })
      .select("id")
      .single();
    if (medError || !medicine) {
      return {
        ok: false,
        error: safeDbError(medError?.message, t.inventory.demoLoadFailed),
      };
    }
    const { error: batchError } = await supabase.rpc("add_batch", {
      p_organization_id: ctx.organization.id,
      p_branch_id: branchId,
      p_medicine_id: medicine.id,
      p_batch_no: demo.batchNo,
      p_expiry_date: expiryDate,
      p_purchase_price: demo.purchasePrice,
      p_selling_price: demo.sellingPrice,
      p_quantity: demo.quantity,
    });
    if (batchError) {
      return {
        ok: false,
        error: safeDbError(batchError.message, t.inventory.demoLoadFailed),
      };
    }
  }
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  redirect("/inventory");
}

export async function removeDemoDataAction(): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  const t = await getServerDictionary();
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
      return {
        ok: false,
        error: t.inventory.demoBlocked,
      };
    }
    return {
      ok: false,
      error: safeDbError(error.message, t.inventory.demoRemoveFailed),
    };
  }
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  redirect("/inventory");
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
