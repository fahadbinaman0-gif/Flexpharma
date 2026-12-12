import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import type {
  StockTakeItemRow,
  StockTakeRow,
} from "@/lib/supabase/database.types";

/**
 * Stock-take reads (server only, migration 0046). Every read
 * requires the Inventory module to be switched on for the caller's
 * role (requirePermission consults the Owner's toggle) and is
 * scoped to the caller's own organization — the browser never
 * supplies an organization_id. RLS enforces the same rule in the
 * database (can_access_stock_takes).
 *
 * The migration may not be applied yet where this code runs (the
 * preview ships before the parent applies 0046). Missing tables
 * must NOT crash the page: readers return `available: false` and
 * the pages show a clear "not set up yet" state, like
 * prescriptions before 0045.
 *
 * Cost hiding: an item's purchase price is attached ONLY when the
 * caller has cost.view (Owner). Everyone else's payload carries
 * purchasePrice: null, so no variance value can be computed or
 * leaked client-side.
 */

const LIST_LIMIT = 100;

/** PostgREST code for "relation does not exist". */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01";
}

export type StockTakeListEntry = {
  take: StockTakeRow;
  batchesTotal: number;
  batchesCounted: number;
  batchesWithVariance: number;
};

export type StockTakeList = {
  /** False when the stock_takes table does not exist yet. */
  available: boolean;
  entries: StockTakeListEntry[];
};

/** Newest first, with per-session count progress. */
export async function listStockTakes(): Promise<StockTakeList> {
  const ctx = await requirePermission("inventory.manage");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_takes")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) {
    if (isMissingTable(error)) return { available: false, entries: [] };
    return { available: true, entries: [] };
  }
  const takes = (data as StockTakeRow[] | null) ?? [];
  if (takes.length === 0) return { available: true, entries: [] };

  const { data: items } = await supabase
    .from("stock_take_items")
    .select("stock_take_id, system_qty, counted_qty")
    .eq("organization_id", ctx.organization.id)
    .in(
      "stock_take_id",
      takes.map((take) => take.id),
    );
  const byTake = new Map<string, StockTakeListEntry>();
  for (const take of takes) {
    byTake.set(take.id, {
      take,
      batchesTotal: 0,
      batchesCounted: 0,
      batchesWithVariance: 0,
    });
  }
  for (const item of items ?? []) {
    const entry = byTake.get(item.stock_take_id);
    if (!entry) continue;
    entry.batchesTotal += 1;
    if (item.counted_qty !== null) {
      entry.batchesCounted += 1;
      if (item.counted_qty !== item.system_qty) {
        entry.batchesWithVariance += 1;
      }
    }
  }
  return { available: true, entries: [...byTake.values()] };
}

export type StockTakeDetailItem = StockTakeItemRow & {
  /** Per-unit purchase price; null unless the caller has cost.view. */
  purchasePrice: number | null;
};

export type StockTakeDetail = {
  available: boolean;
  take: StockTakeRow | null;
  items: StockTakeDetailItem[];
};

export async function getStockTake(
  stockTakeId: string,
): Promise<StockTakeDetail> {
  const ctx = await requirePermission("inventory.manage");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_takes")
    .select("*")
    .eq("id", stockTakeId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (error) {
    if (isMissingTable(error)) {
      return { available: false, take: null, items: [] };
    }
    return { available: true, take: null, items: [] };
  }
  const take = data as StockTakeRow;
  const { data: itemRows } = await supabase
    .from("stock_take_items")
    .select("*")
    .eq("stock_take_id", take.id)
    .eq("organization_id", ctx.organization.id)
    .order("created_at", { ascending: true });
  const items = (itemRows as StockTakeItemRow[] | null) ?? [];

  // Variance value needs purchase prices — Owner only (cost.view).
  const priceByBatch = new Map<string, number>();
  if (canPerform(ctx.membership.role, "cost.view")) {
    const batchIds = items
      .map((item) => item.batch_id)
      .filter((id): id is string => id !== null);
    if (batchIds.length > 0) {
      const { data: batches } = await supabase
        .from("inventory_batches")
        .select("id, purchase_price")
        .eq("organization_id", ctx.organization.id)
        .in("id", batchIds);
      for (const batch of batches ?? []) {
        priceByBatch.set(batch.id, batch.purchase_price);
      }
    }
  }
  return {
    available: true,
    take,
    items: items.map((item) => ({
      ...item,
      purchasePrice:
        item.batch_id === null
          ? null
          : (priceByBatch.get(item.batch_id) ?? null),
    })),
  };
}
