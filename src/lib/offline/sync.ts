import { useSyncExternalStore } from "react";
import {
  listQueuedSales,
  loadCustomers,
  pruneSyncedSales,
  saveCustomers,
  searchCustomersLocal,
  updateQueuedSale,
  type CachedCustomer,
  type QueuedSale,
} from "@/lib/offline/db";
import { lineTotalForQty, type PriceTier } from "@/lib/below-cost";
import { getOfflineCustomersAction } from "@/lib/server/customer-actions";
import {
  getSellablePricesAction,
  syncOfflineSaleAction,
} from "@/lib/server/sale-actions";

/**
 * Reprice a queued sale from today's branch tiers (pure, tested).
 * The server reprices every sale from the batches at the sync, so
 * a batch that changed after queueing can move the total either
 * way. Split-batch lines total per tier, exactly as create_sale
 * charges (Area C2). Returns null when a medicine is no longer
 * sellable at all — then the sale goes as queued and the server
 * says why it cannot take it. Otherwise the paid amount is
 * clamped to the new total: a customer who paid ৳525 for a bill
 * that is now ৳520 overpaid by ৳5 (change the counter already
 * owes them), and the sale must not die on that. A bill that
 * went UP keeps the paid amount as it is — the rest is genuinely
 * still owed, and the server will refuse a walk-in sale for it,
 * honestly.
 */
export type SellablePrice = {
  unitPrice: number;
  priceTiers?: PriceTier[];
};

export function recomputeQueuedSale(
  row: QueuedSale,
  prices: Map<string, number | SellablePrice>,
): QueuedSale | null {
  let subtotal = 0;
  const items = [];
  for (const item of row.items) {
    const price = prices.get(item.medicineId);
    if (price === undefined) return null;
    const tiers =
      typeof price === "number" ? undefined : price.priceTiers;
    const lineTotal =
      tiers && tiers.length > 0
        ? lineTotalForQty(tiers, item.quantity)
        : Math.round(
            item.quantity *
              (typeof price === "number" ? price : price.unitPrice) *
              100,
          ) / 100;
    subtotal += lineTotal;
    items.push({
      ...item,
      // Blended per-unit price for the receipt/display.
      unitPrice:
        item.quantity > 0
          ? Math.round((lineTotal / item.quantity) * 100) / 100
          : item.unitPrice,
    });
  }
  subtotal = Math.round(subtotal * 100) / 100;
  const total = Math.max(
    0,
    Math.round((subtotal - row.discount) * 100) / 100,
  );
  return {
    ...row,
    items,
    total,
    paidAmount: Math.min(row.paidAmount, total),
  };
}

/** Auto-retry cap for retryable sync failures (Area C3). */
export const MAX_SYNC_ATTEMPTS = 5;

const NON_RETRYABLE_CODES = new Set([
  "organization_mismatch",
  "module_disabled",
  "subscription_locked",
  "not_enough_stock",
  "payment_exceeds_total",
  "branch_not_found",
  "customer_not_found",
  "medicine_not_found",
  "not_a_member",
  "invalid_sale",
]);

/**
 * Classify a sync failure (Area C3): by stable errorCode when
 * the server sent one, else by message shape. Non-retryable
 * failures stop auto-syncing (they need a person: fix stock,
 * unlock, discard) — manual Retry still works. Retryable ones
 * (network, timeout, server) auto-retry up to MAX_SYNC_ATTEMPTS.
 */
export function classifySyncError(
  errorCode: string | null | undefined,
  message?: string | null,
): { code: string; retryable: boolean } {
  if (errorCode) {
    return { code: errorCode, retryable: !NON_RETRYABLE_CODES.has(errorCode) };
  }
  const text = (message ?? "").toLowerCase();
  if (text.includes("module_disabled"))
    return { code: "module_disabled", retryable: false };
  if (text.includes("subscription_locked"))
    return { code: "subscription_locked", retryable: false };
  if (text.includes("not enough stock"))
    return { code: "not_enough_stock", retryable: false };
  if (text.includes("payment cannot be more"))
    return { code: "payment_exceeds_total", retryable: false };
  if (text.includes("branch not found"))
    return { code: "branch_not_found", retryable: false };
  if (text.includes("customer not found"))
    return { code: "customer_not_found", retryable: false };
  if (text.includes("medicine not found"))
    return { code: "medicine_not_found", retryable: false };
  if (text.includes("timed out") || text.includes("could not reach"))
    return { code: "network", retryable: true };
  return { code: "server_error", retryable: true };
}

/** May this row auto-sync in the next run? */
export function isAutoSyncable(row: QueuedSale): boolean {
  if (!row.organizationId) return false; // legacy quarantine
  if (row.status === "pending") return row.attempts < MAX_SYNC_ATTEMPTS;
  if (row.status !== "failed") return false;
  if (row.attempts >= MAX_SYNC_ATTEMPTS) return false;
  return classifySyncError(row.errorCode, row.error).retryable;
}

/**
 * Offline sync, Phase 3 (2026-12-06): the client side of the queue.
 *
 * - `useOnlineStatus` mirrors the offline banner's pattern
 *   (useSyncExternalStore on navigator.onLine + the online/offline
 *   events) so the POS screen and the banner never disagree.
 * - `refreshCustomersCache` snapshots the customer list while the
 *   network is up; the picker reads it while offline.
 * - `syncQueuedSales` sends every pending/failed queued sale through
 *   the sync action, one at a time, in queue order. A sale that the
 *   server accepts is marked synced with its sale id (the POS screen
 *   links it to the invoice); a sale the server refuses — usually
 *   "Not enough stock", because someone else sold the last units
 *   while this counter was offline — stays `failed` with the reason,
 *   for the owner to resolve (add stock, then Retry) instead of
 *   silently vanishing. Nothing is ever deleted by the sync.
 */

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export async function refreshCustomersCache(
  organizationId: string,
): Promise<void> {
  if (!navigator.onLine || !organizationId) return;
  try {
    const rows = await getOfflineCustomersAction();
    await saveCustomers(rows, organizationId);
  } catch {
    // A failed snapshot must never break the counter: the picker
    // falls back to whatever was cached before, or manual entry.
  }
}

export async function searchCustomersOffline(
  term: string,
  organizationId: string,
): Promise<CachedCustomer[]> {
  const rows = await loadCustomers(organizationId);
  return searchCustomersLocal(rows, term);
}

export type SyncSummary = {
  attempted: number;
  synced: number;
  failed: number;
  /** Legacy/other-pharmacy rows left untouched this run. */
  skipped: number;
};

/**
 * A server call that never resolves must not strand its sale in
 * "syncing" forever. The caller races it against this timeout and
 * treats a timeout like any other failure — the row goes back to
 * failed and the next run retries it (the RPC's idempotency key
 * makes a retry safe even if the first call actually landed).
 */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("Timed out")), ms),
    ),
  ]);
}

export async function syncQueuedSales(
  organizationId: string,
): Promise<SyncSummary> {
  const summary: SyncSummary = { attempted: 0, synced: 0, failed: 0, skipped: 0 };
  if (!navigator.onLine || !organizationId) return summary;
  // Synced rows prune after 30 days (Area C3).
  await pruneSyncedSales().catch(() => 0);
  const queued = await listQueuedSales(organizationId);
  summary.skipped = queued.filter(
    (row) =>
      !row.organizationId &&
      (row.status === "pending" || row.status === "failed"),
  ).length;
  // A row left "syncing" by an interrupted run (tab closed, network
  // dropped mid-call) is stranded: the run below only picks up
  // pending/failed rows, so without this reset it would never be
  // retried. A run marks its rows syncing itself as it goes, and
  // the same-tab guard keeps two runs from overlapping, so
  // resetting here is safe — the worst case is a duplicate attempt
  // the RPC dedupes by idempotency key. (Seen live 2026-12-06
  // 11:36: the ৳525 sale sat on "Syncing…" for minutes.)
  // Only this pharmacy's rows reset/sync; legacy rows never do.
  for (const row of queued.filter(
    (r) => r.status === "syncing" && r.organizationId === organizationId,
  )) {
    await updateQueuedSale(row.idempotencyKey, { status: "pending" });
  }
  const fresh = await listQueuedSales(organizationId);
  const due = fresh
    .filter(
      (row) => row.organizationId === organizationId && isAutoSyncable(row),
    )
    .sort((a, b) => a.queuedAt - b.queuedAt);
  // Today's tiers, once per branch in the queue (Area C1/C2): a
  // queued sale reprices from ITS branch, split batches included.
  // If a branch fetch fails, its sales go as queued — the server
  // still decides, and a price move just fails that sale honestly.
  const pricesByBranch = new Map<string, Map<string, SellablePrice> | null>();
  for (const branchId of [...new Set(due.map((row) => row.branchId))]) {
    try {
      const rows = await withTimeout(
        getSellablePricesAction(branchId, organizationId),
        30000,
      );
      pricesByBranch.set(
        branchId,
        new Map(
          rows.map((entry) => [
            entry.medicineId,
            { unitPrice: entry.unitPrice, priceTiers: entry.priceTiers },
          ]),
        ),
      );
    } catch {
      pricesByBranch.set(branchId, null);
    }
  }
  for (const row of due) {
    summary.attempted += 1;
    await updateQueuedSale(row.idempotencyKey, {
      status: "syncing",
      attempts: row.attempts + 1,
    });
    let rowToSend = row;
    const prices = pricesByBranch.get(row.branchId);
    if (prices) {
      const recomputed = recomputeQueuedSale(row, prices);
      if (
        recomputed &&
        (recomputed.total !== row.total ||
          recomputed.paidAmount !== row.paidAmount)
      ) {
        await updateQueuedSale(row.idempotencyKey, {
          items: recomputed.items,
          total: recomputed.total,
          paidAmount: recomputed.paidAmount,
        });
        rowToSend = recomputed;
      }
    }
    try {
      const result = await withTimeout(
        syncOfflineSaleAction({
          branchId: rowToSend.branchId,
          items: rowToSend.items.map((item) => ({
            medicineId: item.medicineId,
            quantity: item.quantity,
          })),
          discount: rowToSend.discount,
          paymentMethod: rowToSend.paymentMethod,
          paidAmount: rowToSend.paidAmount,
          customerName: rowToSend.customerName,
          customerPhone: rowToSend.customerPhone,
          customerId: rowToSend.customerId,
          idempotencyKey: rowToSend.idempotencyKey,
          expectedOrganizationId: organizationId,
          newDueCustomer:
            rowToSend.newDueCustomer && !rowToSend.customerId
              ? rowToSend.newDueCustomer
              : null,
        }),
        60000,
      );
      if (result.ok) {
        await updateQueuedSale(row.idempotencyKey, {
          status: "synced",
          error: null,
          errorCode: null,
          syncedSaleId: result.saleId,
          syncedAt: Date.now(),
        });
        summary.synced += 1;
      } else {
        const classified = classifySyncError(result.errorCode, result.error);
        await updateQueuedSale(row.idempotencyKey, {
          status: "failed",
          error: result.error,
          errorCode: classified.code,
        });
        summary.failed += 1;
      }
    } catch {
      await updateQueuedSale(row.idempotencyKey, {
        status: "failed",
        error: "Could not reach the server. It will retry when you are back online.",
        errorCode: "network",
      });
      summary.failed += 1;
    }
  }
  return summary;
}
