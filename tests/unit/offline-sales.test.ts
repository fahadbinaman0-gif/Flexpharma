import "fake-indexeddb/auto";
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/lib/i18n/language-context";
import {
  QueuedSaleReceipt,
  queuedReceiptHtml,
  type ReceiptLabels,
} from "@/components/sales/queued-sale-receipt";
import { recomputeQueuedSale, withTimeout } from "@/lib/offline/sync";
import {
  closeOfflineDb,
  enqueueSale,
  listQueuedSales,
  loadCustomers,
  removeQueuedSale,
  saveCustomers,
  searchCustomersLocal,
  updateQueuedSale,
  type CachedCustomer,
} from "@/lib/offline/db";

/**
 * Offline sales, Phases 2–3 (2026-12-06): the counter queues a sale
 * in IndexedDB while offline and syncs it when the network is back.
 * The IDB layer is tested against fake-indexeddb; the POS screen
 * wiring is pinned by static guards (the screen imports the queue
 * and the sync action, and the dictionary carries the new keys in
 * both languages).
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

const customers: CachedCustomer[] = [
  { organizationId: "org-1", id: "c1", name: "Rahim Uddin", phone: "01711111111" },
  { organizationId: "org-1", id: "c2", name: "Karim Store", phone: null },
  { organizationId: "org-1", id: "c3", name: "Abdul Batin", phone: "01822222222" },
];

async function resetDb(): Promise<void> {
  await closeOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase("flexpharma-offline");
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

beforeEach(async () => {
  await resetDb();
});

afterEach(async () => {
  await resetDb();
});

describe("offline customer snapshot", () => {
  it("saves and loads the cached customers", async () => {
    await saveCustomers(customers, "org-1");
    const loaded = await loadCustomers("org-1");
    expect(loaded).toHaveLength(3);
    expect(loaded.map((row) => row.name)).toContain("Rahim Uddin");
  });

  it("matches by name or phone, case-insensitive, from 2 chars", () => {
    expect(searchCustomersLocal(customers, "rah")).toHaveLength(1);
    expect(searchCustomersLocal(customers, "0182")).toHaveLength(1);
    expect(searchCustomersLocal(customers, "store")).toHaveLength(1);
    expect(searchCustomersLocal(customers, "r")).toHaveLength(0);
    expect(searchCustomersLocal(customers, "zzz")).toHaveLength(0);
  });
});

describe("offline sale queue", () => {
  const sale = {
    organizationId: "org-1",
    idempotencyKey: "11111111-1111-1111-1111-111111111111",
    branchId: "22222222-2222-2222-2222-222222222222",
    items: [
      {
        medicineId: "33333333-3333-3333-3333-333333333333",
        quantity: 2,
        brandName: "Napa 500",
        unitPrice: 1.2,
      },
    ],
    discount: 0,
    paymentMethod: "cash",
    paidAmount: 2.4,
    customerName: "",
    customerPhone: "",
    customerId: null,
    total: 2.4,
    queuedAt: 1700000000000,
  };

  it("enqueues pending, lists newest first, and updates status", async () => {
    const row = await enqueueSale(sale);
    expect(row.status).toBe("pending");
    expect(row.attempts).toBe(0);
    expect(row.error).toBeNull();
    expect(row.syncedSaleId).toBeNull();
    await enqueueSale({ ...sale, idempotencyKey: "44444444-4444-4444-4444-444444444444", queuedAt: 1700000001000 });
    const listed = await listQueuedSales();
    expect(listed).toHaveLength(2);
    expect(listed[0].idempotencyKey).toBe("44444444-4444-4444-4444-444444444444");
    await updateQueuedSale(sale.idempotencyKey, {
      status: "synced",
      syncedSaleId: "55555555-5555-5555-5555-555555555555",
    });
    const after = await listQueuedSales();
    const synced = after.find((r) => r.idempotencyKey === sale.idempotencyKey);
    expect(synced?.status).toBe("synced");
    expect(synced?.syncedSaleId).toBe("55555555-5555-5555-5555-555555555555");
    await removeQueuedSale(sale.idempotencyKey);
    expect(await listQueuedSales()).toHaveLength(1);
  });

  it("marks a failed sync with the server's reason", async () => {
    await enqueueSale(sale);
    await updateQueuedSale(sale.idempotencyKey, {
      status: "failed",
      error: "Not enough stock for Napa 500",
      attempts: 1,
    });
    const [row] = await listQueuedSales();
    expect(row.status).toBe("failed");
    expect(row.error).toBe("Not enough stock for Napa 500");
    expect(row.attempts).toBe(1);
  });
});

describe("repricing a queued sale before the sync", () => {
  // The live case, 2026-12-06 11:26: a ৳525 sale failed with
  // "Payment cannot be more than the sale total" — the 11:11 sales
  // had drained one Ace batch, so the server's total came out
  // below the ৳525 the customer had already paid.
  const row = {
    organizationId: "org-1",
    idempotencyKey: "11111111-1111-1111-1111-111111111111",
    branchId: "22222222-2222-2222-2222-222222222222",
    items: [
      { medicineId: "a-clox", quantity: 1, brandName: "A Clox 500", unitPrice: 430 },
      { medicineId: "ace", quantity: 1, brandName: "Ace 500", unitPrice: 15 },
      { medicineId: "amotid", quantity: 1, brandName: "Amotid 125", unitPrice: 80 },
    ],
    discount: 0,
    paymentMethod: "cash",
    paidAmount: 525,
    customerName: "",
    customerPhone: "",
    customerId: null,
    total: 525,
    queuedAt: 1700000000000,
    status: "pending" as const,
    attempts: 0,
    error: null,
    syncedSaleId: null,
  };

  it("clamps the paid amount when the price fell", () => {
    const prices = new Map([
      ["a-clox", 430],
      ["ace", 10],
      ["amotid", 80],
    ]);
    const fixed = recomputeQueuedSale(row, prices);
    expect(fixed?.total).toBe(520);
    expect(fixed?.paidAmount).toBe(520);
    expect(fixed?.items[1].unitPrice).toBe(10);
  });

  it("keeps the paid amount when the price rose — the rest is still owed", () => {
    const prices = new Map([
      ["a-clox", 430],
      ["ace", 20],
      ["amotid", 80],
    ]);
    const fixed = recomputeQueuedSale(row, prices);
    expect(fixed?.total).toBe(530);
    expect(fixed?.paidAmount).toBe(525);
  });

  it("returns null when a medicine is no longer sellable", () => {
    const prices = new Map([
      ["a-clox", 430],
      ["ace", 15],
    ]);
    expect(recomputeQueuedSale(row, prices)).toBeNull();
  });

  it("the sync fetches today's prices before sending", () => {
    const sync = read("src/lib/offline/sync.ts");
    expect(sync).toContain("getSellablePricesAction");
    expect(sync).toContain("recomputeQueuedSale");
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("getSellablePricesAction");
  });

  it("a stranded 'syncing' row is reset and retried, never left hanging", async () => {
    const sync = read("src/lib/offline/sync.ts");
    expect(sync).toContain("withTimeout");
    expect(sync).toContain("60000");
    expect(sync).toContain("30000");
    // The screen lets a stuck row be retried by hand, and folds
    // the queued list away behind the corner arrow (user, 2026-12-06).
    const screen = read("src/components/sales/pos-screen.tsx");
    expect(screen).toContain('row.status === "syncing"');
    expect(screen).toContain("queuedCollapsed");
    expect(screen).toContain("ChevronDown");
    expect(screen).toContain("ChevronUp");
    expect(screen).toContain("t.pos.queuedShow");
    expect(screen).toContain("t.pos.queuedHide");
  });
});

describe("sync timeout", () => {
  it("resolves a fast promise and rejects one that hangs", async () => {
    await expect(withTimeout(Promise.resolve(42), 50)).resolves.toBe(42);
    await expect(
      withTimeout(new Promise(() => {}), 10),
    ).rejects.toThrow("Timed out");
  });
});

describe("an offline sale stands when the stock ran out", () => {
  // Decided rule, 2026-12-06: the sale already happened at the
  // counter — if another sale took the last units meanwhile, the
  // sync must not fail it. The shortfall goes negative on the
  // earliest unexpired batch for the owner to resolve.
  const migration = read(
    "supabase/migrations/0041_offline_sale_stands_negative_stock.sql",
  );

  it("adds the flag, drops the >= 0 check, and lets only flagged movements go negative", () => {
    expect(migration).toContain("allow_negative boolean not null default false");
    expect(migration).toContain("quantity_on_hand >= 0");
    expect(migration).toContain(
      "if v_new_qty < 0 and not coalesce(new.allow_negative, false) then",
    );
  });

  it("replaces create_sale with the 11-arg version and its grants", () => {
    expect(migration).toContain("p_allow_negative boolean default false");
    expect(migration).toContain(
      "drop function if exists public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid);",
    );
    expect(migration).toContain(
      "grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean) to authenticated;",
    );
  });

  it("takes the shortfall from the earliest unexpired batch, never an expired one", () => {
    expect(migration).toContain("v_alloc_negative boolean[]");
    expect(migration).toContain("and b.expiry_date >= current_date");
    expect(migration).toContain("v_alloc_negative := array_append(v_alloc_negative, true)");
  });

  it("only the offline sync sets the flag; the counter sale defaults to false", () => {
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("allowNegative: true");
    expect(actions).toContain("p_allow_negative: input.allowNegative ?? false");
    const types = read("src/lib/supabase/database.types.ts");
    expect(types).toContain("p_allow_negative?: boolean;");
    expect(types).toContain("allow_negative: boolean;");
  });

  it("a negative batch is flagged out of stock in Inventory", () => {
    const inventory = read("src/lib/validation/inventory.ts");
    expect(inventory).toContain('if (quantity <= 0) return "out_of_stock"');
  });
});

describe("offline receipt", () => {
  const sale = {
    organizationId: "org-1",
    idempotencyKey: "11111111-1111-1111-1111-111111111111",
    branchId: "22222222-2222-2222-2222-222222222222",
    items: [
      {
        medicineId: "33333333-3333-3333-3333-333333333333",
        quantity: 2,
        brandName: "Napa 500",
        unitPrice: 1.2,
      },
      {
        medicineId: "44444444-4444-4444-4444-444444444444",
        quantity: 1,
        brandName: "A Clox 500 mg/vial",
        unitPrice: 430,
      },
    ],
    discount: 10,
    paymentMethod: "cash",
    paidAmount: 500,
    customerName: "",
    customerPhone: "",
    customerId: null,
    total: 422.4,
    queuedAt: 1700000000000,
    status: "pending" as const,
    attempts: 0,
    error: null,
    syncedSaleId: null,
  };
  const labels: ReceiptLabels = {
    title: "Offline receipt",
    note: "Made offline — the final invoice will be available after this sale syncs.",
    item: "Item",
    qty: "Qty",
    price: "Unit price",
    subtotal: "Subtotal",
    discount: "Discount",
    total: "Total to pay",
    paid: "Paid",
    change: "Change to give back",
    due: "Due",
    date: "Date",
    customer: "Customer",
    thanks: "Thank you.",
  };

  it("renders the queued items, totals and the offline note", () => {
    // No JSX in .test.ts files (the vitest include is .ts only) —
    // createElement instead.
    const html = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(QueuedSaleReceipt, {
          sale,
          branchName: "Flexpharma Medicine",
          onClose: () => {},
        }),
      ),
    );
    expect(html).toContain("Napa 500");
    expect(html).toContain("A Clox 500 mg/vial");
    expect(html).toContain("Flexpharma Medicine");
    expect(html).toContain("৳422.40");
    expect(html).toContain("৳77.60");
    expect(html).toContain("Offline receipt");
    expect(html).toContain("Print");
  });

  it("the printable HTML escapes brand names and carries the totals", () => {
    const tricky = {
      ...sale,
      items: [
        { medicineId: "x", quantity: 1, brandName: "Napa <500>", unitPrice: 1.2 },
      ],
      total: 1.2,
      paidAmount: 5,
      discount: 0,
    };
    const html = queuedReceiptHtml(tricky, "Flexpharma Medicine", labels);
    expect(html).toContain("Napa &lt;500&gt;");
    expect(html).not.toContain("Napa <500>");
    expect(html).toContain("৳1.20");
    expect(html).toContain("৳3.80");
    expect(html).toContain("Offline receipt");
  });
});

describe("offline sales wiring", () => {
  it("the POS screen queues offline and syncs on reconnect", () => {
    const screen = read("src/components/sales/pos-screen.tsx");
    expect(screen).toContain("enqueueSale");
    expect(screen).toContain("syncQueuedSales");
    expect(screen).toContain("useOnlineStatus");
    expect(screen).toContain("searchCustomersOffline");
    expect(screen).toContain("t.pos.queueSale");
    expect(screen).toContain("t.pos.offlineSaleNote");
    expect(screen).toContain("t.pos.queuedSales");
    expect(screen).toContain("t.pos.queuedRetry");
    expect(screen).toContain("t.pos.queuedViewInvoice");
    expect(screen).toContain("retryQueuedSale");
    // The queue must read as done at the counter (seen live
    // 2026-12-06: two sales queued, no popup, user could not tell
    // they completed): a toast on queue and on sync, a manual Sync
    // now button, and a 20-second re-check while anything is
    // pending — the 'online' event sometimes never fires for an
    // installed PWA opened offline.
    expect(screen).toContain("toast.success(t.pos.saleQueued)");
    expect(screen).toContain("t.pos.syncNow");
    expect(screen).toContain("setInterval");
    expect(screen).toContain("20000");
    // The queued sale opens its offline receipt at once (the user
    // asked: without internet, is there no invoice at all?) and
    // every queued row reopens it until the sale syncs.
    expect(screen).toContain("QueuedSaleReceipt");
    expect(screen).toContain("setReceiptSale(queuedSale)");
    expect(screen).toContain("t.pos.queuedReceipt");
  });

  it("the sync action shares the counter sale's core, without redirecting", () => {
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("syncOfflineSaleAction");
    expect(actions).toContain("runCreateSale");
    expect(actions).toContain("create_sale");
    expect(actions).toContain("idempotencyKey");
  });

  it("the customer snapshot action exists", () => {
    const actions = read("src/lib/server/customer-actions.ts");
    expect(actions).toContain("getOfflineCustomersAction");
  });

  it("the dictionary carries the offline keys in both languages", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    for (const key of [
      "queueSale:",
      "offlineSaleNote:",
      "saleQueued:",
      "queuedSales:",
      "queuedShow:",
      "queuedHide:",
      "queuedPending:",
      "queuedSyncing:",
      "queuedFailed:",
      "queuedSynced:",
      "queuedRetry:",
      "queuedViewInvoice:",
      "queuedReceipt:",
      "queuedReceiptPending:",
      "queuedReceiptNote:",
      "printFailed:",
      "syncNow:",
      "syncDone:",
      "syncFailed:",
      "offlineCatalogNote:",
    ]) {
      const occurrences = dictionary.split(key).length - 1;
      expect(occurrences).toBe(2);
    }
  });
});
