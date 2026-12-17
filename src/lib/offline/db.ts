import { openDB, type IDBPDatabase } from "idb";

/**
 * Offline sales, Phases 2–3 (2026-12-06): the data the counter needs
 * when the network is gone.
 *
 * - `customers`: the pharmacy's active customers, snapshotted while
 *   online so the picker still works offline (manual name/phone entry
 *   always works too — the form has those fields).
 * - `queue`: sales completed offline. Each row is the exact payload
 *   the server action would have received, plus what the counter
 *   needs to show while it waits: item names, the client total and
 *   when it was queued. The idempotency key is the row key, so a
 *   sync that is retried after a flaky connection can never record
 *   the same sale twice — the `create_sale` RPC is idempotent on it.
 * - `meta`: tiny key/value rows (last customer snapshot, last sync).
 *
 * The sellable list itself is NOT snapshotted here: the service
 * worker caches the /pos page (cacheOnNavigation), so an offline
 * visit shows the stock from the last online visit. The POS screen
 * says so plainly while offline.
 */

export type QueuedSaleStatus = "pending" | "syncing" | "failed" | "synced";

export type QueuedSaleItem = {
  medicineId: string;
  quantity: number;
  /** Display only — the server recomputes prices from the batches. */
  brandName: string;
  unitPrice: number;
};

export type QueuedSale = {
  idempotencyKey: string;
  branchId: string;
  items: QueuedSaleItem[];
  discount: number;
  paymentMethod: string;
  paidAmount: number;
  customerName: string;
  customerPhone: string;
  customerId: string | null;
  /**
   * Due sale to a brand-new customer taken offline (2026-12-16):
   * name/phone/address typed at the counter. At sync the customer
   * is created (or reused by phone) as Credit and linked, before
   * the sale itself is sent. Absent on older queued rows.
   */
  newDueCustomer?: { name: string; phone: string; address: string } | null;
  /** Client-computed total, display only. */
  total: number;
  queuedAt: number;
  status: QueuedSaleStatus;
  attempts: number;
  error: string | null;
  syncedSaleId: string | null;
};

export type CachedCustomer = {
  id: string;
  name: string;
  phone: string | null;
  /** Absent in snapshots cached before customer types existed. */
  customerType?: "regular" | "credit";
};

type OfflineSchema = {
  queue: {
    key: string;
    value: QueuedSale;
  };
  customers: {
    key: string;
    value: CachedCustomer;
  };
  meta: {
    key: string;
    value: { key: string; value: number };
  };
};

const DB_NAME = "flexpharma-offline";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<OfflineSchema>> | null = null;

export function getOfflineDb(): Promise<IDBPDatabase<OfflineSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<OfflineSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("queue")) {
          db.createObjectStore("queue", { keyPath: "idempotencyKey" });
        }
        if (!db.objectStoreNames.contains("customers")) {
          db.createObjectStore("customers", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

/** Test hook: close the shared connection so a fresh DB can open. */
export async function closeOfflineDb(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function saveCustomers(
  rows: CachedCustomer[],
): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction(["customers", "meta"], "readwrite");
  await tx.objectStore("customers").clear();
  for (const row of rows) {
    await tx.objectStore("customers").put(row);
  }
  await tx
    .objectStore("meta")
    .put({ key: "customers-saved-at", value: Date.now() });
  await tx.done;
}

export async function loadCustomers(): Promise<CachedCustomer[]> {
  const db = await getOfflineDb();
  return db.getAll("customers");
}

/** Pure, tested separately: the same match the server search does. */
export function searchCustomersLocal(
  rows: CachedCustomer[],
  term: string,
): CachedCustomer[] {
  const clean = term.trim().toLowerCase();
  if (clean.length < 2) return [];
  return rows
    .filter(
      (row) =>
        row.name.toLowerCase().includes(clean) ||
        (row.phone ?? "").toLowerCase().includes(clean),
    )
    .slice(0, 8);
}

export async function enqueueSale(
  sale: Omit<QueuedSale, "status" | "attempts" | "error" | "syncedSaleId">,
): Promise<QueuedSale> {
  const db = await getOfflineDb();
  const row: QueuedSale = {
    ...sale,
    status: "pending",
    attempts: 0,
    error: null,
    syncedSaleId: null,
  };
  await db.put("queue", row);
  return row;
}

export async function listQueuedSales(): Promise<QueuedSale[]> {
  const db = await getOfflineDb();
  const rows = await db.getAll("queue");
  return rows.sort((a, b) => b.queuedAt - a.queuedAt);
}

export async function updateQueuedSale(
  idempotencyKey: string,
  patch: Partial<
    Pick<
      QueuedSale,
      | "status"
      | "attempts"
      | "error"
      | "syncedSaleId"
      | "items"
      | "total"
      | "paidAmount"
      | "customerId"
      | "customerName"
      | "customerPhone"
      | "newDueCustomer"
    >
  >,
): Promise<void> {
  const db = await getOfflineDb();
  const row = await db.get("queue", idempotencyKey);
  if (!row) return;
  await db.put("queue", { ...row, ...patch });
}

export async function removeQueuedSale(
  idempotencyKey: string,
): Promise<void> {
  const db = await getOfflineDb();
  await db.delete("queue", idempotencyKey);
}

export async function getPendingCount(): Promise<number> {
  const rows = await listQueuedSales();
  return rows.filter(
    (row) => row.status === "pending" || row.status === "failed",
  ).length;
}
