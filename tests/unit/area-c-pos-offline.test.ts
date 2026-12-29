import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  allocationsForQty,
  belowCostInputForTiers,
  findBelowCostLines,
  lineTotalForQty,
  type PriceTier,
} from "@/lib/below-cost";
import { summarizeSellable, stripCostFromSellable } from "@/lib/server/sales";
import {
  chunkArray,
  fetchAllPages,
  fetchAllPagesInChunks,
} from "@/lib/server/fetch-all-pages";
import {
  classifySyncError,
  isAutoSyncable,
  recomputeQueuedSale,
  MAX_SYNC_ATTEMPTS,
} from "@/lib/offline/sync";
import {
  clearSyncedSales,
  closeOfflineDb,
  discardQueuedSale,
  enqueueSale,
  getOfflineDb,
  getPendingCount,
  listQueuedSales,
  loadCustomers,
  pruneSyncedSales,
  saveCustomers,
  updateQueuedSale,
  type QueuedSale,
} from "@/lib/offline/db";
import type { BatchWithMedicine } from "@/lib/server/inventory";
import type { MedicineRow } from "@/lib/supabase/database.types";

/**
 * Area C1–C4 (2026-12-28): branch-scoped POS tiers, split-batch
 * blended totals, per-tier below-cost, org-scoped offline queue,
 * and PostgREST paging.
 */

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

const tiers: PriceTier[] = [
  { batchNo: "B1", expiryDate: "2027-01-01", qty: 5, unitPrice: 10, purchasePrice: 8 },
  { batchNo: "B2", expiryDate: "2027-06-01", qty: 10, unitPrice: 20, purchasePrice: 25 },
];

describe("price tiers (C1/C2)", () => {
  it("allocates FEFO and blends the line total like the RPC", () => {
    expect(allocationsForQty(tiers, 7)).toEqual([
      expect.objectContaining({ quantity: 5, unitPrice: 10 }),
      expect.objectContaining({ quantity: 2, unitPrice: 20 }),
    ]);
    // 5×10 + 2×20 = 90, not FEFO price × qty (70).
    expect(lineTotalForQty(tiers, 7)).toBe(90);
    expect(lineTotalForQty(tiers, 3)).toBe(30);
  });

  it("prices the offline shortfall at the earliest tier", () => {
    const allocs = allocationsForQty(tiers, 20);
    expect(allocs[allocs.length - 1]).toEqual(
      expect.objectContaining({ quantity: 5, unitPrice: 10, shortfall: true }),
    );
    expect(lineTotalForQty(tiers, 20)).toBe(5 * 10 + 10 * 20 + 5 * 10);
  });

  it("judges below-cost per tier, not on the FEFO batch alone", () => {
    // 7 units: tier1 keeps 50 vs cost 40 (fine), tier2 keeps 40
    // vs cost 50 (loss 10). FEFO-only judging would miss it.
    const flagged = findBelowCostLines(
      [belowCostInputForTiers("m1", tiers, 7)],
      0,
    );
    expect(flagged).toHaveLength(1);
    expect(flagged[0].loss).toBe(10);
    // Within the first tier only: no warning.
    expect(
      findBelowCostLines([belowCostInputForTiers("m1", tiers, 5)], 0),
    ).toEqual([]);
  });

  it("unknown-cost tiers never warn", () => {
    const unknown: PriceTier[] = [
      { batchNo: "B1", expiryDate: "2027-01-01", qty: 5, unitPrice: 1, purchasePrice: null },
    ];
    expect(
      findBelowCostLines([belowCostInputForTiers("m1", unknown, 5)], 0),
    ).toEqual([]);
  });
});

function medicine(id: string): MedicineRow {
  return {
    id,
    organization_id: "org-1",
    brand_name: "Napa",
    generic_name: null,
    strength: "500mg",
    dosage_form: "Tablet",
    manufacturer: null,
    barcode: null,
    pack_size: null,
    unit: null,
    data_source: "manual",
    last_verified_at: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  } as unknown as MedicineRow;
}

function batch(
  id: string,
  branchId: string,
  expiry: string,
  qty: number,
  price: number,
  createdAt = "2026-12-01T00:00:00Z",
): BatchWithMedicine {
  return {
    id,
    organization_id: "org-1",
    branch_id: branchId,
    medicine_id: "m1",
    batch_no: id,
    expiry_date: expiry,
    purchase_price: price - 2,
    selling_price: price,
    quantity_on_hand: qty,
    created_at: createdAt,
    updated_at: createdAt,
    medicines: { brand_name: "", generic_name: null, strength: null, dosage_form: null },
  } as unknown as BatchWithMedicine;
}

describe("branch-scoped sellable (C1)", () => {
  const batches = [
    batch("b-other", "branch-2", "2027-01-01", 100, 5),
    batch("b-late", "branch-1", "2027-06-01", 10, 20),
    batch("b-early", "branch-1", "2027-01-01", 5, 10),
  ];

  it("counts only the selected branch, FEFO tiers in RPC order", () => {
    const [entry] = summarizeSellable(
      [medicine("m1")],
      batches,
      "2026-12-28",
      "branch-1",
    );
    expect(entry.branchId).toBe("branch-1");
    expect(entry.availableQty).toBe(15);
    expect(entry.unitPrice).toBe(10);
    expect(entry.priceTiers.map((t) => t.batchNo)).toEqual([
      "b-early",
      "b-late",
    ]);
    expect(lineTotalForQty(entry.priceTiers, 7)).toBe(90);
  });

  it("stripCost also strips tier costs", () => {
    const sellable = summarizeSellable(
      [medicine("m1")],
      batches,
      "2026-12-28",
      "branch-1",
    );
    const stripped = stripCostFromSellable(sellable);
    expect(stripped[0].priceTiers.every((t) => t.purchasePrice === null)).toBe(true);
    expect(sellable[0].priceTiers[0].purchasePrice).toBe(8);
  });

  it("POS page + screen wire branch switch with cart confirm", () => {
    const page = read("src/app/(dashboard)/pos/page.tsx");
    expect(page).toContain("branchId: selectedBranch?.id");
    expect(page).toContain("initialBranchId={selectedBranch?.id}");
    const screen = read("src/components/sales/pos-screen.tsx");
    expect(screen).toContain("onBranchChange");
    expect(screen).toContain("pendingBranchId");
    expect(screen).toContain("router.replace(`/pos?branch=${nextBranchId}`");
    expect(screen).toContain("lineTotalForQty(entry.priceTiers");
    expect(screen).toContain("belowCostInputForTiers");
  });
});

describe("fetchAllPages (C4)", () => {
  it("walks pages until a short page", async () => {
    const all = Array.from({ length: 2500 }, (_, i) => i);
    const rows = await fetchAllPages<number>(
      async (from, to) => ({ data: all.slice(from, to + 1), error: null }),
      1000,
    );
    expect(rows).toHaveLength(2500);
    expect(rows[2499]).toBe(2499);
  });

  it("propagates page errors with their code", async () => {
    await expect(
      fetchAllPages(async () => ({
        data: null,
        error: { message: "column removed_at does not exist", code: "42703" },
      })),
    ).rejects.toMatchObject({ code: "42703" });
  });

  it("chunks .in() keys and pages each chunk", async () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    const seen: number[][] = [];
    const rows = await fetchAllPagesInChunks<number, number>(
      [1, 2, 3],
      async (chunk) => {
        seen.push(chunk);
        return { data: chunk, error: null };
      },
      2,
    );
    expect(seen).toEqual([[1, 2], [3]]);
    expect(rows).toEqual([1, 2, 3]);
  });

  it("paged readers order by id tiebreak", () => {
    for (const file of [
      "src/lib/server/inventory.ts",
      "src/lib/server/customers.ts",
      "src/lib/server/debtors.ts",
      "src/lib/server/returns.ts",
      "src/lib/server/stock-takes.ts",
      "src/lib/server/catalog.ts",
      "src/lib/server/restock.ts",
    ]) {
      const src = read(file);
      expect(src, file).toContain("fetchAllPages");
      expect(src, file).toContain('.order("id"');
    }
    // Restock order fix: newest purchase first, id tiebreaks.
    const restock = read("src/lib/server/restock.ts");
    expect(restock).toContain("purchase.created_at");
  });
});

async function resetDb(): Promise<void> {
  await closeOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase("flexpharma-offline");
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

const queuedInput = {
  organizationId: "org-1",
  branchId: "branch-1",
  items: [
    { medicineId: "m1", quantity: 7, brandName: "Napa", unitPrice: 10 },
  ],
  discount: 0,
  paymentMethod: "cash",
  paidAmount: 70,
  customerName: "",
  customerPhone: "",
  customerId: null,
  total: 70,
  queuedAt: 1700000000000,
};

describe("offline org scope (C3)", () => {
  beforeEach(resetDb);
  afterEach(resetDb);

  it("customers cache per organization only", async () => {
    await saveCustomers(
      [{ id: "c1", name: "Rahim", phone: "017" }],
      "org-1",
    );
    await saveCustomers(
      [{ id: "c1", name: "Other", phone: "018" }],
      "org-2",
    );
    expect((await loadCustomers("org-1")).map((r) => r.name)).toEqual(["Rahim"]);
    expect((await loadCustomers("org-2")).map((r) => r.name)).toEqual(["Other"]);
    expect(await loadCustomers("")).toEqual([]);
  });

  it("queue lists own + legacy, never another pharmacy's", async () => {
    await enqueueSale({ ...queuedInput, idempotencyKey: "k-own" });
    await enqueueSale({
      ...queuedInput,
      organizationId: "org-2",
      idempotencyKey: "k-other",
    });
    // Legacy row: written raw, no organizationId (pre-v2 shape).
    const db = await getOfflineDb();
    await db.put("queue", {
      ...queuedInput,
      organizationId: null,
      idempotencyKey: "k-legacy",
      status: "pending",
      attempts: 0,
      error: null,
      syncedSaleId: null,
    } as QueuedSale);
    const visible = await listQueuedSales("org-1");
    expect(visible.map((r) => r.idempotencyKey).sort()).toEqual([
      "k-legacy",
      "k-own",
    ]);
    // Legacy never counts as pending for auto-sync.
    expect(await getPendingCount("org-1")).toBe(1);
    await discardQueuedSale("k-legacy");
    expect(
      (await listQueuedSales("org-1")).map((r) => r.idempotencyKey),
    ).toEqual(["k-own"]);
  });

  it("prunes synced after 30 days and clears synced on demand", async () => {
    const now = 1800000000000;
    await enqueueSale({ ...queuedInput, idempotencyKey: "k-old" });
    await enqueueSale({ ...queuedInput, idempotencyKey: "k-new" });
    await updateQueuedSale("k-old", {
      status: "synced",
      syncedSaleId: "s1",
      syncedAt: now - 31 * 24 * 60 * 60 * 1000,
    });
    await updateQueuedSale("k-new", {
      status: "synced",
      syncedSaleId: "s2",
      syncedAt: now - 1000,
    });
    expect(await pruneSyncedSales(now)).toBe(1);
    expect(await clearSyncedSales("org-1")).toBe(1);
    expect(await listQueuedSales("org-1")).toEqual([]);
  });

  it("classifies retryable vs stuck and caps attempts", () => {
    expect(classifySyncError("module_disabled")).toEqual({
      code: "module_disabled",
      retryable: false,
    });
    expect(classifySyncError(null, "Not enough stock for Napa")).toEqual({
      code: "not_enough_stock",
      retryable: false,
    });
    expect(classifySyncError("network").retryable).toBe(true);
    expect(classifySyncError(null, "Timed out").retryable).toBe(true);
    const base = {
      ...queuedInput,
      idempotencyKey: "k",
      status: "failed" as const,
      attempts: 1,
      error: "x",
      errorCode: "network",
      syncedSaleId: null,
    } as QueuedSale;
    expect(isAutoSyncable(base)).toBe(true);
    expect(
      isAutoSyncable({ ...base, attempts: MAX_SYNC_ATTEMPTS }),
    ).toBe(false);
    expect(
      isAutoSyncable({ ...base, errorCode: "subscription_locked" }),
    ).toBe(false);
    expect(isAutoSyncable({ ...base, organizationId: null })).toBe(false);
  });

  it("reprices a queued sale with branch tiers (blended)", () => {
    const row = {
      ...queuedInput,
      idempotencyKey: "k",
      status: "pending" as const,
      attempts: 0,
      error: null,
      syncedSaleId: null,
    } as QueuedSale;
    const fixed = recomputeQueuedSale(
      row,
      new Map([["m1", { unitPrice: 10, priceTiers: tiers }]]),
    );
    // 7 units split 5×10 + 2×20 = 90; paid 70 stays (rest owed).
    expect(fixed?.total).toBe(90);
    expect(fixed?.paidAmount).toBe(70);
  });

  it("sync + actions carry org and branch guards", () => {
    const sync = read("src/lib/offline/sync.ts");
    expect(sync).toContain("getSellablePricesAction(branchId, organizationId)");
    expect(sync).toContain("expectedOrganizationId: organizationId");
    expect(sync).toContain("isAutoSyncable");
    const actions = read("src/lib/server/sale-actions.ts");
    expect(actions).toContain("organization_mismatch");
    expect(actions).toContain('"check_below_cost"');
    const screen = read("src/components/sales/pos-screen.tsx");
    expect(screen).toContain("discardQueuedSale");
    expect(screen).toContain("clearSyncedSales");
    expect(screen).toContain("isLegacyQueuedSale");
  });
});
