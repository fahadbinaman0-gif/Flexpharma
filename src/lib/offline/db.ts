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
  /**
   * Owning pharmacy (Area C3, DB v2). Null/absent = a legacy row
   * queued before org-scoping: quarantined — never auto-synced,
   * never shown with customer details, discard only.
   */
  organizationId: string | null;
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
  /** Stable sync error code (Area C3); UI localizes from this. */
  errorCode?: string | null;
  syncedSaleId: string | null;
  /** When the sync landed; synced rows prune after 30 days. */
  syncedAt?: number | null;
};

export type CachedCustomer = {
  /** Owning pharmacy (Area C3, DB v2); legacy rows are dropped. */
  organizationId: string;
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
    indexes: { "by-org": string };
  };
  customers: {
    key: [string, string];
    value: CachedCustomer;
    indexes: { "by-org": string };
  };
  meta: {
    key: string;
    value: { key: string; value: number };
  };
};

const DB_NAME = "flexpharma-offline";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<OfflineSchema>> | null = null;

export function getOfflineDb(): Promise<IDBPDatabase<OfflineSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<OfflineSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, tx) {
        if (!db.objectStoreNames.contains("queue")) {
          const queue = db.createObjectStore("queue", {
            keyPath: "idempotencyKey",
          });
          queue.createIndex("by-org", "organizationId");
        } else if (
          !tx.objectStore("queue").indexNames.contains("by-org")
        ) {
          // Legacy queued sales stay, unindexed (no organizationId):
          // quarantined, never auto-synced, discard only (C3).
          tx.objectStore("queue").createIndex("by-org", "organizationId");
        }
        if (oldVersion < 2 && db.objectStoreNames.contains("customers")) {
          // v1 customers have no organization: cached PII of an
          // unknown pharmacy. Drop the snapshot; it re-caches
          // org-scoped on the next online visit.
          db.deleteObjectStore("customers");
        }
        if (!db.objectStoreNames.contains("customers")) {
          const customers = db.createObjectStore("customers", {
            keyPath: ["organizationId", "id"],
          });
          customers.createIndex("by-org", "organizationId");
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
  rows: Array<Omit<CachedCustomer, "organizationId">>,
  organizationId: string,
): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction(["customers", "meta"], "readwrite");
  const store = tx.objectStore("customers");
  // Replace only this pharmacy's snapshot; another login's cache
  // on the same device is untouched (and never read here).
  const oldKeys = await store.index("by-org").getAllKeys(organizationId);
  for (const key of oldKeys) await store.delete(key);
  for (const row of rows) {
    await store.put({ ...row, organizationId });
  }
  await tx
    .objectStore("meta")
    .put({ key: "customers-saved-at", value: Date.now() });
  await tx.done;
}

export async function loadCustomers(
  organizationId: string,
): Promise<CachedCustomer[]> {
  if (!organizationId) return [];
  const db = await getOfflineDb();
  return db.getAllFromIndex("customers", "by-org", organizationId);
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
  sale: Omit<
    QueuedSale,
    "status" | "attempts" | "error" | "errorCode" | "syncedSaleId" | "syncedAt" | "organizationId"
  > & { organizationId: string },
): Promise<QueuedSale> {
  const db = await getOfflineDb();
  const row: QueuedSale = {
    ...sale,
    status: "pending",
    attempts: 0,
    error: null,
    errorCode: null,
    syncedSaleId: null,
    syncedAt: null,
  };
  await db.put("queue", row);
  return row;
}

/**
 * Queued sales visible to one pharmacy: its own rows plus legacy
 * quarantined rows (no organization — shown minimal, discard
 * only). Another pharmacy's rows on this device never appear.
 * Without an organizationId, returns everything (tests/internal).
 */
export async function listQueuedSales(
  organizationId?: string,
): Promise<QueuedSale[]> {
  const db = await getOfflineDb();
  const rows = await db.getAll("queue");
  const visible = organizationId
    ? rows.filter(
        (row) => !row.organizationId || row.organizationId === organizationId,
      )
    : rows;
  return visible.sort((a, b) => b.queuedAt - a.queuedAt);
}

/** True for a pre-v2 row with no owning pharmacy (quarantine). */
export function isLegacyQueuedSale(row: QueuedSale): boolean {
  return !row.organizationId;
}

export async function updateQueuedSale(
  idempotencyKey: string,
  patch: Partial<
    Pick<
      QueuedSale,
      | "status"
      | "attempts"
      | "error"
      | "errorCode"
      | "syncedSaleId"
      | "syncedAt"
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

export async function getPendingCount(
  organizationId?: string,
): Promise<number> {
  const rows = await listQueuedSales(organizationId);
  return rows.filter(
    (row) =>
      !!row.organizationId &&
      (row.status === "pending" || row.status === "failed"),
  ).length;
}

/** Discard a queued sale for good (confirm is the caller's job). */
export async function discardQueuedSale(
  idempotencyKey: string,
): Promise<void> {
  await removeQueuedSale(idempotencyKey);
}

export const SYNCED_PRUNE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Delete synced rows older than 30 days (Area C3) so the queue
 * does not grow forever. Returns how many were pruned.
 */
export async function pruneSyncedSales(
  now: number = Date.now(),
  maxAgeMs: number = SYNCED_PRUNE_MS,
): Promise<number> {
  const db = await getOfflineDb();
  const rows = await db.getAll("queue");
  let pruned = 0;
  for (const row of rows) {
    if (row.status !== "synced") continue;
    const landedAt = row.syncedAt ?? row.queuedAt;
    if (now - landedAt > maxAgeMs) {
      await db.delete("queue", row.idempotencyKey);
      pruned += 1;
    }
  }
  return pruned;
}

/**
 * Clear this pharmacy's synced rows now (the POS "Clear synced"
 * button). Legacy synced rows go too — they belong to nobody.
 * Other pharmacies' rows are untouched.
 */
export async function clearSyncedSales(
  organizationId: string,
): Promise<number> {
  const db = await getOfflineDb();
  const rows = await db.getAll("queue");
  let cleared = 0;
  for (const row of rows) {
    if (row.status !== "synced") continue;
    if (row.organizationId && row.organizationId !== organizationId) continue;
    await db.delete("queue", row.idempotencyKey);
    cleared += 1;
  }
  return cleared;
}
