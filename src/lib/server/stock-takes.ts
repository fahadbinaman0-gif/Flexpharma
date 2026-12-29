import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
  looseTable,
} from "@/lib/server/fetch-all-pages";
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
    .order("id", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) {
    if (isMissingTable(error)) return { available: false, entries: [] };
    return { available: true, entries: [] };
  }
  const takes = (data as StockTakeRow[] | null) ?? [];
  if (takes.length === 0) return { available: true, entries: [] };

  // Chunked .in() + paging (Area C4): 100 takes can hold far
  // more than 1000 item rows; progress counts must be complete.
  let items: {
    stock_take_id: string;
    system_qty: number;
    counted_qty: number | null;
  }[];
  try {
    items = await fetchAllPagesInChunks(
      takes.map((take) => take.id),
      (chunk, from, to) =>
        supabase
          .from("stock_take_items")
          .select("id, stock_take_id, system_qty, counted_qty")
          .eq("organization_id", ctx.organization.id)
          .in("stock_take_id", chunk)
          .order("id", { ascending: true })
          .range(from, to) as PromiseLike<{
          data:
            | {
                stock_take_id: string;
                system_qty: number;
                counted_qty: number | null;
              }[]
            | null;
          error: { message?: string; code?: string } | null;
        }>,
    );
  } catch (error) {
    if (isMissingTable(error as { code?: string })) {
      return { available: false, entries: [] };
    }
    throw error;
  }
  const byTake = new Map<string, StockTakeListEntry>();
  for (const take of takes) {
    byTake.set(take.id, {
      take,
      batchesTotal: 0,
      batchesCounted: 0,
      batchesWithVariance: 0,
    });
  }
  for (const item of items) {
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
  // Paged (Area C4): a big pharmacy's take has >1000 batches.
  let items: StockTakeItemRow[];
  try {
    items = await fetchAllPages<StockTakeItemRow>(
      (from, to) =>
        supabase
          .from("stock_take_items")
          .select("*")
          .eq("stock_take_id", take.id)
          .eq("organization_id", ctx.organization.id)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to) as PromiseLike<{
          data: StockTakeItemRow[] | null;
          error: { message?: string; code?: string } | null;
        }>,
    );
  } catch (error) {
    if (isMissingTable(error as { code?: string })) {
      return { available: false, take: null, items: [] };
    }
    throw error;
  }

  // Variance value needs purchase prices — Owner only (cost.view).
  const priceByBatch = new Map<string, number>();
  if (canPerform(ctx.membership.role, "cost.view")) {
    const batchIds = items
      .map((item) => item.batch_id)
      .filter((id): id is string => id !== null);
    if (batchIds.length > 0) {
      // Masked view (0055 cost revoke); table fallback pre-0055
      // is handled by the caller-visible error path below.
      const loadPrices = (source: string) =>
        fetchAllPagesInChunks<
          { id: string; purchase_price: number | null },
          string
        >([...new Set(batchIds)], (chunk, from, to) =>
          looseTable(supabase, source)
          .select("id, purchase_price")
          .eq("organization_id", ctx.organization.id)
          .in("id", chunk)
          .order("id", { ascending: true })
            .range(from, to) as unknown as PromiseLike<{
            data: { id: string; purchase_price: number | null }[] | null;
            error: { message?: string; code?: string } | null;
          }>,
        );
      let batches: { id: string; purchase_price: number | null }[];
      try {
        batches = await loadPrices("inventory_batches_masked");
      } catch (error) {
        const code = (error as { code?: string }).code;
        const message = error instanceof Error ? error.message : "";
        if (
          code !== "42P01" &&
          code !== "PGRST205" &&
          !message.includes("inventory_batches_masked")
        ) {
          throw error;
        }
        batches = await loadPrices("inventory_batches");
      }
      for (const batch of batches) {
        if (batch.purchase_price !== null) {
          priceByBatch.set(batch.id, Number(batch.purchase_price));
        }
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
