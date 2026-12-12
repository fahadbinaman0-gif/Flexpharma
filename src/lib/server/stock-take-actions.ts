"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  countedQtySchema,
  stockTakeSchema,
} from "@/lib/validation/stock-takes";
import {
  canApplyStockTake,
  canStockTakeAction,
  planStockTakeApply,
  stockTakeMedicineLabel,
  type StockTakeLine,
  type StockTakeSearchMedicine,
} from "@/lib/stock-take";
import { listBranches } from "@/lib/server/inventory";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";
import type { StockTakeItemRow } from "@/lib/supabase/database.types";

/**
 * Stock-take Server Actions (migration 0046).
 *
 * Every action requires the Inventory module to be switched on for
 * the caller's role and resolves the organization from the
 * authenticated membership — the browser never decides
 * organization_id or role. Counts save as you go (each counted
 * quantity is written immediately), so a draft can be left and
 * resumed from any device.
 *
 * Applying NEVER writes stock directly: each variance is posted
 * through the existing adjust_stock RPC with reason
 * 'count_correction', so movement history stays the single ledger.
 * The draft -> completed transition is claimed first with a
 * conditional UPDATE (status = 'draft'), which makes applying
 * twice impossible even on a double tap; batches that cannot be
 * posted (sold meanwhile below zero, batch gone, RPC error) are
 * skipped, named in apply_note, and reported to the caller.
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
  if (message.includes("stock_takes") || message.includes("42P01")) {
    return "Stock takes are not set up yet. This will start working once the setup is finished.";
  }
  return message;
}

export async function createStockTakeAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const parsed = stockTakeSchema.safeParse({
    name: formData.get("name") ?? undefined,
    note: formData.get("note") ?? undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the form — some details are missing or invalid.",
    };
  }
  const branches = await listBranches();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_takes")
    .insert({
      organization_id: ctx.organization.id,
      branch_id: branches[0]?.id ?? null,
      name: parsed.data.name ?? null,
      note: parsed.data.note ?? null,
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    return {
      ok: false,
      error: safeDbError(error?.message, "Could not start the stock take."),
    };
  }
  revalidatePath("/stock-takes");
  redirectWithToast(`/stock-takes/${data.id}`);
}

/**
 * Medicine search for the counting screen: the pharmacy's own
 * stocked medicines with their batches (FEFO order), marking
 * batches already in this stock take.
 */
export async function searchStockTakeMedicinesAction(
  stockTakeId: string,
  term: string,
): Promise<StockTakeSearchMedicine[]> {
  if (!isSupabaseConfigured()) return [];
  const ctx = await requirePermission("inventory.manage");
  const clean = term.trim().replace(/[,%().]/g, "");
  if (clean.length < 2) return [];
  const supabase = await createClient();
  const { data: medicines } = await supabase
    .from("medicines")
    .select("id, brand_name, generic_name, strength, dosage_form")
    .eq("organization_id", ctx.organization.id)
    .eq("is_active", true)
    .or(
      `brand_name.ilike.%${clean}%,generic_name.ilike.%${clean}%,barcode.ilike.%${clean}%`,
    )
    .order("brand_name", { ascending: true })
    .limit(8);
  if (!medicines || medicines.length === 0) return [];

  const [{ data: batches }, { data: existing }] = await Promise.all([
    supabase
      .from("inventory_batches")
      .select("id, medicine_id, batch_no, expiry_date, quantity_on_hand")
      .eq("organization_id", ctx.organization.id)
      .in(
        "medicine_id",
        medicines.map((medicine) => medicine.id),
      )
      .order("expiry_date", { ascending: true }),
    supabase
      .from("stock_take_items")
      .select("batch_id")
      .eq("stock_take_id", stockTakeId)
      .eq("organization_id", ctx.organization.id),
  ]);
  const addedBatchIds = new Set(
    (existing ?? [])
      .map((item) => item.batch_id)
      .filter((id): id is string => id !== null),
  );
  return medicines.map((medicine) => ({
    medicineId: medicine.id,
    label: stockTakeMedicineLabel(medicine),
    genericName: medicine.generic_name,
    batches: (batches ?? [])
      .filter((batch) => batch.medicine_id === medicine.id)
      .map((batch) => ({
        batchId: batch.id,
        batchNo: batch.batch_no,
        expiryDate: batch.expiry_date,
        quantityOnHand: batch.quantity_on_hand,
        alreadyAdded: addedBatchIds.has(batch.id),
      })),
  }));
}

/**
 * Add every batch of a medicine to the count, snapshotting each
 * batch's current system quantity. Batches already in the count
 * are left untouched (their snapshot and count stand).
 */
export async function addMedicineToStockTakeAction(
  stockTakeId: string,
  medicineId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();

  const { data: take } = await supabase
    .from("stock_takes")
    .select("id, status")
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (!take) return { ok: false, error: "Stock take not found." };
  if (!canStockTakeAction(take.status, "count")) {
    return { ok: false, error: "This stock take is already completed." };
  }

  const { data: medicine } = await supabase
    .from("medicines")
    .select("id, brand_name, strength, dosage_form")
    .eq("id", medicineId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (!medicine) {
    return { ok: false, error: "Medicine not found in your pharmacy." };
  }
  const { data: batches } = await supabase
    .from("inventory_batches")
    .select("id, batch_no, expiry_date, quantity_on_hand")
    .eq("organization_id", ctx.organization.id)
    .eq("medicine_id", medicine.id)
    .order("expiry_date", { ascending: true });
  if (!batches || batches.length === 0) {
    return {
      ok: false,
      error: "This medicine has no batches to count. Add stock first.",
    };
  }
  const label = stockTakeMedicineLabel(medicine);
  const { error } = await supabase.from("stock_take_items").upsert(
    batches.map((batch) => ({
      stock_take_id: take.id,
      organization_id: ctx.organization.id,
      medicine_id: medicine.id,
      batch_id: batch.id,
      medicine_label: label,
      batch_no: batch.batch_no,
      expiry_date: batch.expiry_date,
      system_qty: batch.quantity_on_hand,
    })),
    { onConflict: "stock_take_id,batch_id", ignoreDuplicates: true },
  );
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not add the medicine."),
    };
  }
  revalidatePath(`/stock-takes/${take.id}`);
  return { ok: true };
}

/** Save one batch's counted quantity (counts save as you go). */
export async function setCountedQtyAction(
  stockTakeId: string,
  itemId: string,
  countedQty: number | null,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  let value: number | null = null;
  if (countedQty !== null) {
    const parsed = countedQtySchema.safeParse(countedQty);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Counted quantity must be a whole number, zero or more.",
      };
    }
    value = parsed.data;
  }
  const supabase = await createClient();
  const { data: take } = await supabase
    .from("stock_takes")
    .select("id, status")
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (!take) return { ok: false, error: "Stock take not found." };
  if (!canStockTakeAction(take.status, "count")) {
    return { ok: false, error: "This stock take is already completed." };
  }
  const { error } = await supabase
    .from("stock_take_items")
    .update({ counted_qty: value })
    .eq("id", itemId)
    .eq("stock_take_id", take.id)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the count."),
    };
  }
  revalidatePath(`/stock-takes/${take.id}`);
  return { ok: true };
}

/** Remove one batch from a draft count (stock untouched). */
export async function removeStockTakeItemAction(
  stockTakeId: string,
  itemId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();
  const { data: take } = await supabase
    .from("stock_takes")
    .select("id, status")
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (!take) return { ok: false, error: "Stock take not found." };
  if (!canStockTakeAction(take.status, "count")) {
    return { ok: false, error: "This stock take is already completed." };
  }
  const { error } = await supabase
    .from("stock_take_items")
    .delete()
    .eq("id", itemId)
    .eq("stock_take_id", take.id)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not remove the batch."),
    };
  }
  revalidatePath(`/stock-takes/${take.id}`);
  return { ok: true };
}

/** Discard a draft: deletes the session, stock untouched. */
export async function discardStockTakeAction(
  stockTakeId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_takes")
    .delete()
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .eq("status", "draft")
    .select("id");
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not discard the stock take."),
    };
  }
  if (!data || data.length === 0) {
    return {
      ok: false,
      error: "Only a draft stock take can be discarded.",
    };
  }
  revalidatePath("/stock-takes");
  redirectWithToast("/stock-takes");
}

/**
 * Apply the count: post one count_correction adjustment per batch
 * with a variance, through adjust_stock. Owner/Manager only (the
 * RPC enforces the same). See the file header for the claim-first
 * and skip-and-report rules.
 */
export async function applyStockTakeAction(
  stockTakeId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  if (!canApplyStockTake(ctx.membership.role)) {
    return {
      ok: false,
      error:
        "Only the Owner or a Manager can apply a stock take. Your counts are saved — ask them to review and apply.",
    };
  }
  const supabase = await createClient();

  const { data: take } = await supabase
    .from("stock_takes")
    .select("id, name, status")
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (!take) return { ok: false, error: "Stock take not found." };
  if (!canStockTakeAction(take.status, "apply")) {
    return { ok: false, error: "This stock take is already completed." };
  }

  const { data: itemRows } = await supabase
    .from("stock_take_items")
    .select("*")
    .eq("stock_take_id", take.id)
    .eq("organization_id", ctx.organization.id)
    .order("created_at", { ascending: true });
  const items = (itemRows as StockTakeItemRow[] | null) ?? [];
  const counted = items.filter((item) => item.counted_qty !== null);
  if (counted.length === 0) {
    return {
      ok: false,
      error: "Count at least one batch before applying.",
    };
  }

  // Current quantities, for the changed-since-count check.
  const batchIds = items
    .map((item) => item.batch_id)
    .filter((id): id is string => id !== null);
  const currentQtyByBatch = new Map<string, number>();
  if (batchIds.length > 0) {
    const { data: batches } = await supabase
      .from("inventory_batches")
      .select("id, quantity_on_hand")
      .eq("organization_id", ctx.organization.id)
      .in("id", batchIds);
    for (const batch of batches ?? []) {
      currentQtyByBatch.set(batch.id, batch.quantity_on_hand);
    }
  }
  const lines: StockTakeLine[] = items.map((item) => ({
    itemId: item.id,
    batchId: item.batch_id,
    medicineId: item.medicine_id,
    systemQty: item.system_qty,
    countedQty: item.counted_qty,
    purchasePrice: null,
  }));
  const decisions = planStockTakeApply(lines, currentQtyByBatch);
  const itemById = new Map(items.map((item) => [item.id, item]));

  // Claim the transition first: only one apply can win, even on a
  // double tap or two devices at once.
  const { data: claimed, error: claimError } = await supabase
    .from("stock_takes")
    .update({
      status: "completed",
      completed_by: ctx.user.id,
      completed_at: new Date().toISOString(),
    })
    .eq("id", take.id)
    .eq("organization_id", ctx.organization.id)
    .eq("status", "draft")
    .select("id");
  if (claimError) {
    return {
      ok: false,
      error: safeDbError(claimError.message, "Could not apply the stock take."),
    };
  }
  if (!claimed || claimed.length === 0) {
    return { ok: false, error: "This stock take is already completed." };
  }

  const note = take.name
    ? `Stock take: ${take.name}`
    : "Stock take count correction";
  let applied = 0;
  const problems: string[] = [];
  for (const decision of decisions) {
    const item = itemById.get(decision.itemId);
    const label = item
      ? `${item.medicine_label}${item.batch_no ? ` (batch ${item.batch_no})` : ""}`
      : "A batch";
    if (decision.kind === "skip") {
      if (decision.reason === "would-go-negative") {
        problems.push(
          `${label}: skipped — stock changed since counting and applying would go below zero. Recount this batch.`,
        );
      } else if (decision.reason === "batch-missing") {
        problems.push(`${label}: skipped — the batch no longer exists.`);
      }
      continue;
    }
    const { error } = await supabase.rpc("adjust_stock", {
      p_batch_id: decision.batchId,
      p_type: decision.type,
      p_quantity: decision.quantity,
      p_note: note,
      p_reason: "count_correction",
    });
    if (error) {
      problems.push(
        `${label}: could not adjust (${safeDbError(error.message, "unknown error")}).`,
      );
      continue;
    }
    applied += 1;
    // Record what was posted on the (now frozen) item row through
    // the narrow RPC — RLS refuses plain item updates once the
    // session is completed. If recording fails, the movement
    // ledger still holds the truth.
    await supabase.rpc("record_stock_take_applied", {
      p_item_id: decision.itemId,
      p_delta: decision.delta,
    });
  }

  if (problems.length > 0) {
    await supabase
      .from("stock_takes")
      .update({ apply_note: problems.join("\n").slice(0, 4000) })
      .eq("id", take.id)
      .eq("organization_id", ctx.organization.id);
  }
  revalidatePath("/stock-takes");
  revalidatePath(`/stock-takes/${take.id}`);
  revalidatePath("/inventory");
  const skipped = problems.length;
  return {
    ok: true,
    message:
      skipped === 0
        ? `Stock take applied — ${applied} batch${applied === 1 ? "" : "es"} adjusted.`
        : `Stock take applied — ${applied} adjusted, ${skipped} skipped. See the note on this record.`,
  };
}
