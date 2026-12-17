import { useSyncExternalStore } from "react";
import {
  listQueuedSales,
  loadCustomers,
  saveCustomers,
  searchCustomersLocal,
  updateQueuedSale,
  type CachedCustomer,
  type QueuedSale,
} from "@/lib/offline/db";
import {
  createOrReuseDueCustomerAction,
  getOfflineCustomersAction,
} from "@/lib/server/customer-actions";
import {
  getSellablePricesAction,
  syncOfflineSaleAction,
} from "@/lib/server/sale-actions";
import { saleLineTotal } from "@/lib/validation/sales";

/**
 * Reprice a queued sale from today's FEFO prices (pure, tested).
 * The server reprices every sale from the batches at the sync, so
 * a batch that changed after queueing can move the total either
 * way. Returns null when a medicine is no longer sellable at all —
 * then the sale goes as queued and the server says why it cannot
 * take it. Otherwise the paid amount is clamped to the new total:
 * a customer who paid ৳525 for a bill that is now ৳520 overpaid
 * by ৳5 (change the counter already owes them), and the sale must
 * not die on that. A bill that went UP keeps the paid amount as
 * it is — the rest is genuinely still owed, and the server will
 * refuse a walk-in sale for it, honestly.
 */
export function recomputeQueuedSale(
  row: QueuedSale,
  prices: Map<string, number>,
): QueuedSale | null {
  let subtotal = 0;
  const items = [];
  for (const item of row.items) {
    const unitPrice = prices.get(item.medicineId);
    if (unitPrice === undefined) return null;
    subtotal += saleLineTotal(item.quantity, unitPrice);
    items.push({ ...item, unitPrice });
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

export async function refreshCustomersCache(): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const rows = await getOfflineCustomersAction();
    await saveCustomers(rows);
  } catch {
    // A failed snapshot must never break the counter: the picker
    // falls back to whatever was cached before, or manual entry.
  }
}

export async function searchCustomersOffline(
  term: string,
): Promise<CachedCustomer[]> {
  const rows = await loadCustomers();
  return searchCustomersLocal(rows, term);
}

export type SyncSummary = {
  attempted: number;
  synced: number;
  failed: number;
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

export async function syncQueuedSales(): Promise<SyncSummary> {
  const summary: SyncSummary = { attempted: 0, synced: 0, failed: 0 };
  if (!navigator.onLine) return summary;
  const queued = await listQueuedSales();
  // A row left "syncing" by an interrupted run (tab closed, network
  // dropped mid-call) is stranded: the run below only picks up
  // pending/failed rows, so without this reset it would never be
  // retried. A run marks its rows syncing itself as it goes, and
  // the same-tab guard keeps two runs from overlapping, so
  // resetting here is safe — the worst case is a duplicate attempt
  // the RPC dedupes by idempotency key. (Seen live 2026-12-06
  // 11:36: the ৳525 sale sat on "Syncing…" for minutes.)
  for (const row of queued.filter((r) => r.status === "syncing")) {
    await updateQueuedSale(row.idempotencyKey, { status: "pending" });
  }
  // Re-read: the rows just reset are "pending" in the store now,
  // but still "syncing" in the copy above.
  const fresh = await listQueuedSales();
  // Today's prices, once per run: a queued sale is repriced from
  // them before sending (see recomputeQueuedSale). If the fetch
  // itself fails, the sales go as queued — the server still
  // decides, and a price move just fails that sale honestly.
  let prices: Map<string, number> | null = null;
  try {
    const rows = await withTimeout(getSellablePricesAction(), 30000);
    prices = new Map(rows.map((entry) => [entry.medicineId, entry.unitPrice]));
  } catch {
    prices = null;
  }
  const due = fresh
    .filter((row) => row.status === "pending" || row.status === "failed")
    .sort((a, b) => a.queuedAt - b.queuedAt);
  for (const row of due) {
    summary.attempted += 1;
    await updateQueuedSale(row.idempotencyKey, {
      status: "syncing",
      attempts: row.attempts + 1,
    });
    let rowToSend = row;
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
      // Due sale to a new customer queued offline: create (or reuse
      // by phone) the Credit customer first and link the sale to
      // them, so the due lands on a real customer record. The link
      // is persisted before the sale sends — a retry after a flaky
      // connection reuses it instead of creating anyone twice.
      if (rowToSend.newDueCustomer && !rowToSend.customerId) {
        const created = await withTimeout(
          createOrReuseDueCustomerAction(rowToSend.newDueCustomer),
          60000,
        );
        if (!created.ok) {
          await updateQueuedSale(row.idempotencyKey, {
            status: "failed",
            error: created.error,
          });
          summary.failed += 1;
          continue;
        }
        await updateQueuedSale(row.idempotencyKey, {
          customerId: created.customer.id,
          customerName: created.customer.name,
          customerPhone: created.customer.phone ?? rowToSend.customerPhone,
          newDueCustomer: null,
        });
        rowToSend = {
          ...rowToSend,
          customerId: created.customer.id,
          customerName: created.customer.name,
          customerPhone: created.customer.phone ?? rowToSend.customerPhone,
          newDueCustomer: null,
        };
      }
      // 60 seconds is enough for a cold start plus the sale; longer
      // than that the call is treated as failed, so the row comes
      // back to "failed" with Retry instead of sitting on
      // "Syncing…" until the app is closed.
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
        }),
        60000,
      );
      if (result.ok) {
        await updateQueuedSale(row.idempotencyKey, {
          status: "synced",
          error: null,
          syncedSaleId: result.saleId,
        });
        summary.synced += 1;
      } else {
        await updateQueuedSale(row.idempotencyKey, {
          status: "failed",
          error: result.error,
        });
        summary.failed += 1;
      }
    } catch {
      await updateQueuedSale(row.idempotencyKey, {
        status: "failed",
        error: "Could not reach the server. It will retry when you are back online.",
      });
      summary.failed += 1;
    }
  }
  return summary;
}
