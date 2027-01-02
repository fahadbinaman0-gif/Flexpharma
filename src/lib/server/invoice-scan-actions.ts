"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  INVOICE_SCAN_DAILY_CAP,
  INVOICE_SCAN_MAX_PAGES,
  INVOICE_SCAN_PROMPT,
  INVOICE_SCAN_REREAD_DAILY_CAP,
  invoiceFromGeminiBody,
  isDuplicateInvoice,
  mergeScannedInvoices,
  needsInvoiceReread,
  type ScannedInvoice,
} from "@/lib/invoice-scan";
import { classifyVisionHttpError, VISION_PRIMARY_MODEL, VISION_RECOUNT_MODEL, type VisionErrorCode } from "@/lib/vision-scan";
import { AuthError, requirePermission, verifyBranchOwnership } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fail, mapDbError, planLimitMax } from "@/lib/server/error-mapping";
import { checkMedicineLimit } from "@/lib/server/plan-limits";
import { purchaseItemsToRpc, purchaseSchema } from "@/lib/validation/purchases";
import { defaultPackSize } from "@/lib/strip-pricing";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Purchase invoice scan (owner 2027-01-01). Photo(s) -> Gemini
 * extraction -> owner review -> existing create_purchase_draft +
 * confirm_purchase RPCs add stock atomically per purchase.
 * Photo never stored; key server env only. Extraction is a
 * suggestion — confirm re-validates everything server-side.
 */
const counts = new Map<string, { day: string; count: number }>();
const rereadCounts = new Map<string, { day: string; count: number }>();
function takeSlot(map: Map<string, { day: string; count: number }>, org: string, cap: number) {
  const day = new Date().toISOString().slice(0, 10);
  const rec = map.get(org);
  if (!rec || rec.day !== day) { map.set(org, { day, count: 1 }); return true; }
  if (rec.count >= cap) return false;
  rec.count += 1; return true;
}

async function callGemini(key: string, model: string, mime: string, b64: string) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      { method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: INVOICE_SCAN_PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0, thinkingConfig: { thinkingLevel: "low" } },
        }),
        signal: AbortSignal.timeout(45_000) });
    if (!res.ok) {
      const err = await res.json().catch(() => null) as { error?: { message?: string; status?: string } } | null;
      console.error("invoice-scan gemini error", res.status, err?.error?.status, err?.error?.message?.slice(0, 200));
      return { ok: false as const, status: res.status };
    }
    const inv = invoiceFromGeminiBody(await res.json().catch(() => null));
    return inv ? { ok: true as const, invoice: inv } : { ok: false as const, status: -1 };
  } catch { return { ok: false as const, status: 0 }; }
}

export type InvoiceScanResult =
  | { ok: true; invoice: ScannedInvoice; duplicate: boolean }
  | { ok: false; code: VisionErrorCode | "forbidden" };

export async function scanPurchaseInvoiceAction(formData: FormData): Promise<InvoiceScanResult> {
  let orgId: string;
  try {
    const ctx = await requirePermission("purchases.manage");
    await requireUsableSubscription();
    orgId = ctx.organization.id;
  } catch (e) {
    return { ok: false, code: e instanceof AuthError ? "forbidden" : "failed" };
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, code: "not_configured" };
  const images = formData.getAll("image").filter((i): i is File => i instanceof File && i.size > 0);
  if (images.length === 0 || images.length > INVOICE_SCAN_MAX_PAGES || images.some((i) => i.size > 4_000_000)) {
    return { ok: false, code: "unreadable" };
  }
  if (!takeSlot(counts, orgId, INVOICE_SCAN_DAILY_CAP)) return { ok: false, code: "daily_cap" };

  const pages: ScannedInvoice[] = [];
  for (const image of images) {
    const b64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    const mime = image.type || "image/jpeg";
    const primary = await callGemini(key, process.env.GEMINI_VISION_MODEL || VISION_PRIMARY_MODEL, mime, b64);
    if (!primary.ok) {
      return { ok: false, code: primary.status > 0 ? classifyVisionHttpError(primary.status) : primary.status === -1 ? "unreadable" : "failed" };
    }
    let inv = primary.invoice;
    // Dense invoice text: totals mismatch / low confidence gets
    // one stronger re-read, capped under Flash free quota.
    if (needsInvoiceReread(inv) && takeSlot(rereadCounts, orgId, INVOICE_SCAN_REREAD_DAILY_CAP)) {
      const again = await callGemini(key, process.env.GEMINI_VISION_RECOUNT_MODEL || VISION_RECOUNT_MODEL, mime, b64);
      if (again.ok && again.invoice.items.length >= inv.items.length) inv = again.invoice;
    }
    pages.push(inv);
  }
  const invoice = mergeScannedInvoices(pages);
  if (invoice.items.length === 0) return { ok: false, code: "unreadable" };

  let duplicate = false;
  if (invoice.invoiceNo) {
    const supabase = await createClient();
    const { data } = await supabase.from("purchases")
      .select("invoice_no, suppliers(name)")
      .eq("organization_id", orgId).eq("invoice_no", invoice.invoiceNo).limit(5);
    duplicate = isDuplicateInvoice(
      (data ?? []).map((r) => ({ invoiceNo: r.invoice_no, supplierName: (r.suppliers as { name: string } | null)?.name ?? "" })),
      invoice.invoiceNo, invoice.supplierName);
  }
  return { ok: true, invoice, duplicate };
}

const reviewedItem = z.object({
  medicineId: z.string().uuid().nullable(),
  newMedicine: z.object({
    brand: z.string().trim().min(1).max(200), strength: z.string().trim().max(100).nullable(),
    generic: z.string().trim().max(200).nullable(), company: z.string().trim().max(200).nullable(),
    form: z.string().trim().max(100).nullable(), packSize: z.number().int().min(2).max(1000).nullable(),
  }).nullable(),
  batchNo: z.string().trim().min(1).max(100),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantity: z.number().int().positive(),
  purchasePrice: z.number().min(0),
  sellingPrice: z.number().min(0),
});
const reviewedSchema = z.object({
  supplierId: z.string().uuid().nullable(),
  newSupplier: z.object({ name: z.string().trim().min(1).max(200), phone: z.string().trim().max(30).nullable() }).nullable(),
  branchId: z.string().uuid(),
  invoiceNo: z.string().trim().min(1).max(100),
  invoiceTotal: z.number().min(0).nullable(),
  forceDuplicate: z.boolean(),
  items: z.array(reviewedItem).min(1).max(200),
});

/**
 * Confirm reviewed scan: create supplier/medicines the owner
 * approved on review, then existing draft+confirm RPCs. If
 * confirm fails the draft remains for fixing — stock never
 * half-adds (confirm_purchase is one transaction).
 */
export async function confirmScannedPurchaseAction(payload: unknown): Promise<ActionResult & { purchaseId?: string }> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  const ctx = await requirePermission("purchases.manage");
  await requireUsableSubscription();
  const parsed = reviewedSchema.safeParse(payload);
  if (!parsed.success) return fail("checkForm");
  const v = parsed.data;
  await verifyBranchOwnership(v.branchId);
  const supabase = await createClient();

  if (!v.forceDuplicate) {
    const { data: dup } = await supabase.from("purchases").select("id")
      .eq("organization_id", ctx.organization.id).eq("invoice_no", v.invoiceNo)
      .neq("status", "reversed").limit(1);
    if (dup && dup.length > 0) return fail("checkForm");
  }

  let supplierId = v.supplierId;
  if (!supplierId) {
    if (!v.newSupplier) return fail("checkForm");
    const { data, error } = await supabase.from("suppliers")
      .insert({ organization_id: ctx.organization.id, name: v.newSupplier.name, phone: v.newSupplier.phone })
      .select("id");
    if (error || !data?.length) return fail(mapDbError(error, "supplierSaveFailed"));
    supplierId = data[0].id;
  }

  const items = [];
  for (const item of v.items) {
    let medicineId = item.medicineId;
    if (!medicineId) {
      if (!item.newMedicine) return fail("checkForm");
      const limitError = await checkMedicineLimit();
      if (limitError) {
        const max = planLimitMax(limitError);
        return max === undefined ? fail("planLimit", { upgradeLink: true })
          : fail("planLimitMedicines", { params: { max }, upgradeLink: true });
      }
      const nm = item.newMedicine;
      const { data, error } = await supabase.from("medicines").insert({
        organization_id: ctx.organization.id, brand_name: nm.brand, generic_name: nm.generic,
        strength: nm.strength, dosage_form: nm.form, manufacturer: nm.company, barcode: null,
        pack_size: nm.packSize ? String(nm.packSize) : defaultPackSize(nm.form),
        unit: null, min_stock: 10, data_source: "manual",
      }).select("id");
      if (error || !data?.length) return fail(mapDbError(error, "medicineSaveFailed"));
      medicineId = data[0].id;
    }
    items.push({ medicineId, batchNo: item.batchNo, expiryDate: item.expiryDate,
      quantity: item.quantity, purchasePrice: item.purchasePrice, sellingPrice: item.sellingPrice });
  }

  const purchase = purchaseSchema.safeParse({
    supplierId, branchId: v.branchId, invoiceNo: v.invoiceNo,
    invoiceTotal: v.invoiceTotal, items });
  if (!purchase.success) return fail("checkForm");

  const { data: purchaseId, error } = await supabase.rpc("create_purchase_draft", {
    p_organization_id: ctx.organization.id, p_branch_id: v.branchId,
    p_supplier_id: supplierId, p_invoice_no: v.invoiceNo,
    p_items: purchaseItemsToRpc(purchase.data.items),
    p_idempotency_key: crypto.randomUUID(),
    p_invoice_total: v.invoiceTotal,
  });
  if (error || !purchaseId) return fail(mapDbError(error, "purchaseCreateFailed"));
  const { error: confirmError } = await supabase.rpc("confirm_purchase", { p_purchase_id: purchaseId });
  revalidatePath("/purchases"); revalidatePath("/inventory"); revalidatePath("/medicines");
  if (confirmError) return { ...fail(mapDbError(confirmError, "purchaseConfirmFailed")), purchaseId };
  return { ok: true, purchaseId };
}
