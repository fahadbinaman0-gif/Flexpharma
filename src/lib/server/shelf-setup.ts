import { createClient } from "@/lib/supabase/server";
import { todayDhakaISO } from "@/lib/dates";
import { primaryCoveredByStock } from "@/lib/primary-medicines";
import { normalizeSearchText } from "@/lib/search";
import {
  checkShelfPlanLimit,
  getShelf,
  planShelfSelections,
  shelfItemId,
  type Shelf,
  type ShelfItemPlan,
  type ShelfItemState,
  type ShelfSelectionInput,
} from "@/lib/shelf-setup";
import { findCatalogMedicineId, listMedicineKeys } from "@/lib/server/catalog";
import { listBranches } from "@/lib/server/inventory";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { getMyPlan } from "@/lib/server/plan-limits";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { PLANS } from "@/lib/subscriptions/plans";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";
import { defaultPackSize } from "@/lib/strip-pricing";

/**
 * Welcome setup + shelf categories (server only).
 *
 * Gate mirrors the Excel import: BOTH module switches
 * (medicines.manage + inventory.manage, stored toggle is the
 * authority) and an Owner/Manager role, because the database
 * itself (RLS + add_batch) refuses Staff medicine/batch writes.
 *
 * Curated shelf rows resolve against the DGDA catalog the same
 * normalised way Primary medicines does (brand + generic +
 * strength + form), with a brand + generic fallback so a strength
 * written slightly differently in the catalog still resolves to
 * the real row — the screen then shows the catalog row's own
 * values. A row that resolves to nothing is "unresolved": shown,
 * never tickable, never invented.
 *
 * Stock creation reuses the Add stock path: a new medicine is the
 * same catalog-copy insert as quickAddStockAction, and every batch
 * goes through the add_batch RPC, so movement history stays the
 * single ledger. Batch numbers are generated server-side
 * (SHELF-<date>-<random>), like the import's generated batches and
 * the Add stock dialog's pre-filled STK- number — a shelf form
 * with a batch field per row would be unusable, and the number is
 * on the batch record for anyone who needs it.
 */

export type ShelfErrorCode =
  | "forbidden"
  | "noBranch"
  | "planLimit"
  | "invalidRows"
  | "saveFailed";

export interface ShelfRowView {
  itemId: string;
  state: ShelfItemState;
  brandName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
  /** Catalog reference price per unit, pre-filled as the selling
   * price like Add stock; the shopkeeper confirms or changes it. */
  retailPrice: number | null;
}

export interface ShelfSetupResult {
  createdMedicines: number;
  addedBatches: number;
  medicineOnly: number;
  skippedStocked: number;
  failed: number;
}

type GateContext = Awaited<ReturnType<typeof requirePermission>>;

async function requireShelfGate(): Promise<GateContext> {
  const ctx = await requirePermission("medicines.manage");
  await requirePermission("inventory.manage");
  if (ctx.membership.role === "staff") {
    throw new AuthError(
      "forbidden",
      "Only the Owner or a Manager can use setup.",
    );
  }
  return ctx;
}

/** Page gate: same rule as the actions, as a boolean for rendering. */
export async function canUseShelfSetup(): Promise<boolean> {
  try {
    await requireShelfGate();
    return true;
  } catch (error) {
    if (error instanceof AuthError) return false;
    throw error;
  }
}

/**
 * When the welcome banner was dismissed, or null. Read with its
 * own one-column query: before migration 0047 is applied the
 * column does not exist, the query errors, and the banner simply
 * shows (dismissal not persisted yet) instead of breaking the
 * dashboard.
 */
export async function getWelcomeDismissedAt(
  organizationId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("welcome_setup_dismissed_at")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !data) return null;
  return data.welcome_setup_dismissed_at ?? null;
}

/**
 * "I'll look around first": persist the dismissal through the
 * 0047 RPC (Owner/Manager; organizations UPDATE is Owner-only in
 * RLS). Returns whether it persisted — before 0047 is applied it
 * does not, and the caller still navigates away; the banner will
 * show again next visit until the migration lands.
 */
export async function dismissWelcomeSetup(): Promise<{
  ok: boolean;
  persisted: boolean;
}> {
  let ctx: GateContext;
  try {
    ctx = await requireShelfGate();
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, persisted: false };
    throw error;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_welcome_setup", {
    p_organization_id: ctx.organization.id,
  });
  return { ok: true, persisted: !error };
}

interface ResolvedShelf {
  shelf: Shelf;
  rows: ShelfRowView[];
  catalogByItemId: Map<string, MedicineCatalogRow>;
  existingMedicineIdByItemId: Map<string, string>;
  states: Map<string, ShelfItemState>;
  activeMedicineCount: number;
}

/**
 * Resolve one shelf against the catalog and this pharmacy's own
 * medicines/stock. "stocked" uses the Primary medicines rule: any
 * sellable batch (unexpired, quantity >= 1, Dhaka today) with the
 * same generic + strength + form covers the row, whatever the
 * brand. "exists" is the exact catalog medicine already copied in
 * but with no sellable stock — ticking adds a batch to it.
 */
async function resolveShelf(shelf: Shelf): Promise<ResolvedShelf> {
  const ctx = await requireShelfGate();
  const supabase = await createClient();
  const brands = [...new Set(shelf.items.map((item) => item.brand_name))];
  const [catalogResult, keys, batchesResult] = await Promise.all([
    supabase.from("medicine_catalog").select("*").in("brand_name", brands),
    listMedicineKeys(),
    supabase
      .from("inventory_batches")
      .select("medicine_id")
      .eq("organization_id", ctx.organization.id)
      .gt("quantity_on_hand", 0)
      .gte("expiry_date", todayDhakaISO()),
  ]);
  const catalogRows = (catalogResult.data ?? []) as MedicineCatalogRow[];
  const stockedMedicineIds = new Set(
    (batchesResult.data ?? []).map((row) => row.medicine_id),
  );
  const sellable = keys
    .filter((key) => stockedMedicineIds.has(key.id))
    .map((key) => ({
      medicine: {
        generic_name: key.generic_name,
        strength: key.strength,
        dosage_form: key.dosage_form,
      },
    }));

  const rows: ShelfRowView[] = [];
  const catalogByItemId = new Map<string, MedicineCatalogRow>();
  const existingMedicineIdByItemId = new Map<string, string>();
  const states = new Map<string, ShelfItemState>();

  for (const item of shelf.items) {
    const itemId = shelfItemId(item);
    const sameBrandGeneric = catalogRows.filter(
      (entry) =>
        normalizeSearchText(entry.brand_name) ===
          normalizeSearchText(item.brand_name) &&
        normalizeSearchText(entry.generic_name) ===
          normalizeSearchText(item.generic_name),
    );
    const entry =
      sameBrandGeneric.find(
        (candidate) =>
          normalizeSearchText(candidate.strength) ===
            normalizeSearchText(item.strength) &&
          normalizeSearchText(candidate.dosage_form) ===
            normalizeSearchText(item.dosage_form),
      ) ??
      sameBrandGeneric.find(
        (candidate) =>
          normalizeSearchText(candidate.strength) ===
          normalizeSearchText(item.strength),
      ) ??
      sameBrandGeneric[0] ??
      null;

    if (!entry) {
      states.set(itemId, "unresolved");
      rows.push({
        itemId,
        state: "unresolved",
        brandName: item.brand_name,
        genericName: item.generic_name,
        strength: item.strength,
        dosageForm: item.dosage_form,
        manufacturer: null,
        retailPrice: null,
      });
      continue;
    }

    catalogByItemId.set(itemId, entry);
    const existingId = findCatalogMedicineId(entry, keys);
    if (existingId) existingMedicineIdByItemId.set(itemId, existingId);
    const covered = primaryCoveredByStock(
      {
        generic_name: entry.generic_name,
        strength: entry.strength,
        dosage_form: entry.dosage_form,
      },
      sellable,
    );
    const state: ShelfItemState = covered
      ? "stocked"
      : existingId
        ? "exists"
        : "new";
    states.set(itemId, state);
    rows.push({
      itemId,
      state,
      brandName: entry.brand_name,
      genericName: entry.generic_name,
      strength: entry.strength,
      dosageForm: entry.dosage_form,
      manufacturer: entry.manufacturer,
      retailPrice: entry.retail_price,
    });
  }

  return {
    shelf,
    rows,
    catalogByItemId,
    existingMedicineIdByItemId,
    states,
    activeMedicineCount: keys.length,
  };
}

/** Shelf rows for the detail page (gate enforced). */
export async function getShelfRows(
  shelfId: string,
): Promise<{ shelf: Shelf; rows: ShelfRowView[]; branchName: string } | null> {
  const shelf = getShelf(shelfId);
  if (!shelf) return null;
  const [resolved, branches] = await Promise.all([
    resolveShelf(shelf),
    listBranches(),
  ]);
  return {
    shelf,
    rows: resolved.rows,
    branchName: branches[0]?.name ?? "",
  };
}

export type SubmitShelfResult =
  | { ok: true; result: ShelfSetupResult }
  | {
      ok: false;
      errorCode: ShelfErrorCode;
      /** Per-row reasons for errorCode "invalidRows". */
      invalid?: Array<{ itemId: string; reason: string }>;
      plan?: { current: number; added: number; max: number };
    };

/**
 * Save one shelf. The browser sends only curated item ids + field
 * text; state, catalog rows and the plan limit are all re-derived
 * here from fresh reads. Any invalid ticked row refuses the whole
 * submit before the first write (no partial silent failure), and
 * so does plan-limit overflow. Otherwise rows are independent: a
 * failed row is counted and the rest still save, and re-saving
 * the same shelf afterwards skips what is now stocked.
 */
export async function submitShelf(
  shelfId: string,
  selections: Array<{
    itemId: string;
    ticked: boolean;
    quantity: string;
    sellingPrice: string;
    purchasePrice: string;
    expiryDate: string;
  }>,
): Promise<SubmitShelfResult> {
  const shelf = getShelf(shelfId);
  if (!shelf) return { ok: false, errorCode: "saveFailed" };

  let ctx: GateContext;
  try {
    ctx = await requireShelfGate();
    await requireUsableSubscription();
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, errorCode: "forbidden" };
    }
    throw error;
  }

  const branches = await listBranches();
  const branch = branches[0];
  if (!branch) return { ok: false, errorCode: "noBranch" };

  const resolved = await resolveShelf(shelf);
  const byItemId = new Map(selections.map((s) => [s.itemId, s]));
  // Cost hiding: roles without cost.view (Manager) never set a
  // purchase price here — whatever the browser sends is dropped
  // and the batch records ৳0, like a blank purchase price.
  const canSeeCost = canPerform(ctx.membership.role, "cost.view");
  const inputs: ShelfSelectionInput[] = shelf.items.map((item) => {
    const itemId = shelfItemId(item);
    const sent = byItemId.get(itemId);
    return {
      itemId,
      state: resolved.states.get(itemId) ?? "unresolved",
      ticked: sent?.ticked === true,
      quantity: String(sent?.quantity ?? ""),
      sellingPrice: String(sent?.sellingPrice ?? ""),
      purchasePrice: canSeeCost ? String(sent?.purchasePrice ?? "") : "",
      expiryDate: String(sent?.expiryDate ?? ""),
    };
  });
  const plans = planShelfSelections(inputs, todayDhakaISO());

  const invalid = plans.filter((plan) => plan.action === "invalid");
  if (invalid.length > 0) {
    return {
      ok: false,
      errorCode: "invalidRows",
      invalid: invalid.map((plan) => ({
        itemId: plan.itemId,
        reason: plan.reason ?? "incompleteStock",
      })),
    };
  }

  const plan = await getMyPlan();
  const limit = checkShelfPlanLimit(
    resolved.activeMedicineCount,
    plans,
    resolved.states,
    PLANS[plan].maxMedicines,
  );
  if (limit.exceeded && limit.maxMedicines !== null) {
    return {
      ok: false,
      errorCode: "planLimit",
      plan: {
        current: limit.currentMedicines,
        added: limit.newMedicines,
        max: limit.maxMedicines,
      },
    };
  }

  const supabase = await createClient();
  const result: ShelfSetupResult = {
    createdMedicines: 0,
    addedBatches: 0,
    medicineOnly: 0,
    skippedStocked: 0,
    failed: 0,
  };
  const stamp = todayDhakaISO().replaceAll("-", "");
  // Two curated rows can resolve to the same catalog row through
  // the brand + generic fallback (e.g. a cream and ear drops):
  // the medicine is created once and later rows batch onto it,
  // never duplicated.
  const medicineIdByCatalogId = new Map<string, string>();

  for (const itemPlan of plans) {
    if (itemPlan.action === "skip") {
      if (itemPlan.reason === "alreadyStocked") result.skippedStocked += 1;
      continue;
    }
    const entry = resolved.catalogByItemId.get(itemPlan.itemId);
    if (!entry) {
      result.failed += 1;
      continue;
    }
    let medicineId =
      resolved.existingMedicineIdByItemId.get(itemPlan.itemId) ??
      medicineIdByCatalogId.get(entry.id) ??
      null;
    if (!medicineId) {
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
        result.failed += 1;
        continue;
      }
      medicineId = data.id;
      result.createdMedicines += 1;
    }
    medicineIdByCatalogId.set(entry.id, medicineId);
    if (itemPlan.action === "medicine_only") {
      result.medicineOnly += 1;
      continue;
    }
    const batchNo = `SHELF-${stamp}-${crypto.randomUUID().slice(0, 8)}`;
    const { error } = await supabase.rpc("add_batch", {
      p_organization_id: ctx.organization.id,
      p_branch_id: branch.id,
      p_medicine_id: medicineId,
      p_batch_no: batchNo,
      p_expiry_date: itemPlan.expiryDate as string,
      // Decimal strings: PostgREST casts them to NUMERIC exactly,
      // so no binary float ever touches a stored price.
      p_purchase_price: itemPlan.purchasePrice as unknown as number,
      p_selling_price: itemPlan.sellingPrice as unknown as number,
      p_quantity: itemPlan.quantity as number,
    });
    if (error) {
      result.failed += 1;
      continue;
    }
    result.addedBatches += 1;
  }

  return { ok: true, result };
}

export type { ShelfItemPlan };
