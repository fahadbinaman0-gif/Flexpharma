/**
 * "Bring again / আবার আনতে হবে" list — pure helpers (owner request
 * 2027-01-01). POS staff add a finished or low medicine with one tap;
 * the list lives in Purchases → Restock planner, where it is ticked
 * Brought or removed and can become a purchase draft.
 *
 * Everything here is pure and unit-tested: the server actions
 * (src/lib/server/bring-again.ts) and both screens share these rules,
 * so de-duplication and ordering can never drift between POS and
 * Restock. The database (migration 0056) also enforces one pending
 * row per medicine per pharmacy.
 */

export type BringAgainStatus = "pending" | "brought";

export interface BringAgainItem {
  id: string;
  /** Null for a typed name from a POS search that found nothing. */
  medicineId: string | null;
  /** Name snapshot taken when the item was added. */
  medicineName: string;
  note: string | null;
  /** Optional "how many to bring" note; never stock, never money. */
  qtyNote: number | null;
  status: BringAgainStatus;
  createdAt: string;
  broughtAt: string | null;
}

/** Longest name the list accepts (matches the migration 0056 check). */
export const BRING_AGAIN_NAME_MAX = 200;

/** Trim + collapse inner whitespace; null when nothing usable remains. */
export function cleanBringAgainName(
  raw: string | null | undefined,
): string | null {
  const name = (raw ?? "").trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > BRING_AGAIN_NAME_MAX) return null;
  return name;
}

/** Case/space-insensitive comparison form for typed names. */
export function normalizeBringAgainName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Identity of a list entry for de-duplication: the medicine when one is
 * linked, otherwise the normalised typed name. A linked row and a typed
 * row with the same name are different keys on purpose — the typed one
 * may be a different strength the counter could not find.
 */
export function bringAgainKey(item: {
  medicineId: string | null;
  medicineName: string;
}): string {
  return item.medicineId
    ? `med:${item.medicineId}`
    : `name:${normalizeBringAgainName(item.medicineName)}`;
}

/**
 * Drop duplicate PENDING entries, keeping the oldest (the one waiting
 * longest). Brought history rows are kept as they are — the same
 * medicine may be brought, then added again later.
 */
export function dedupeBringAgain<T extends BringAgainItem>(items: T[]): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];
  const oldestFirst = [...items].sort((a, b) =>
    a.createdAt !== b.createdAt
      ? a.createdAt < b.createdAt
        ? -1
        : 1
      : a.id < b.id
        ? -1
        : 1,
  );
  for (const item of oldestFirst) {
    if (item.status === "pending") {
      const key = bringAgainKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    kept.push(item);
  }
  return kept;
}

/**
 * Display order: pending first, longest-waiting at the top (oldest
 * added first), then brought history, most recently brought first.
 * Name breaks ties so the order is stable.
 */
export function sortBringAgain<T extends BringAgainItem>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
    if (a.status === "pending") {
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    } else {
      const aBrought = a.broughtAt ?? a.createdAt;
      const bBrought = b.broughtAt ?? b.createdAt;
      if (aBrought !== bBrought) return aBrought > bBrought ? -1 : 1;
    }
    return a.medicineName.localeCompare(b.medicineName);
  });
}

/**
 * Should a stocked POS row offer the Bring again tap? Only when the
 * pharmacy set a minimum stock and what is left is at or below it.
 * Out-of-stock rows always offer it (handled by the caller); a
 * medicine with no minimum set (0) never nags while it still sells.
 */
export function isLowStockForBringAgain(
  availableQty: number,
  minStock: number,
): boolean {
  return availableQty > 0 && minStock > 0 && availableQty <= minStock;
}

/** One pre-filled purchase-form line (same shape the Restock planner sends). */
export interface BringAgainPurchaseLine {
  medicineId: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
}

/**
 * Purchase-draft lines for the pending items that link to a real
 * medicine. Typed-name items are skipped (the purchase form needs a
 * medicine row; the owner adds those by hand). Quantity is the qty
 * note when set, else 1; prices are 0 for the owner to fill in from
 * the supplier invoice — the list never invents a price.
 */
export function bringAgainPurchaseLines(
  items: BringAgainItem[],
): BringAgainPurchaseLine[] {
  const lines: BringAgainPurchaseLine[] = [];
  const seen = new Set<string>();
  for (const item of dedupeBringAgain(items)) {
    if (item.status !== "pending" || !item.medicineId) continue;
    if (seen.has(item.medicineId)) continue;
    seen.add(item.medicineId);
    lines.push({
      medicineId: item.medicineId,
      quantity:
        item.qtyNote !== null && item.qtyNote > 0 ? item.qtyNote : 1,
      purchasePrice: 0,
      sellingPrice: 0,
    });
  }
  return lines;
}

/** One company section of the dedicated Bring again page. */
export interface BringAgainCompanyGroup<T extends BringAgainItem> {
  /** Manufacturer name; null = typed name / medicine has no company. */
  company: string | null;
  items: { item: T; /** Overall serial in the full pending list. */ serial: number }[];
}

/**
 * Group the pending list company-wise for the dedicated page
 * (owner request 2027-01-01: "list kora osudh gulo company wise
 * alada alada kore dekhte parbo"). The company comes from the
 * linked medicine's manufacturer — the list row itself stores no
 * company, so a typed name (or a medicine with no manufacturer)
 * lands in the null group, shown last as "Unknown company".
 *
 * Serials are OVERALL: an item keeps its number in the full
 * longest-waiting-first list even inside its company section and
 * under a company filter, so "serial 4" always means the same
 * medicine however the list is sliced. Companies sort A–Z
 * (case-insensitive); items inside a group keep waiting order.
 */
export function groupBringAgainByCompany<T extends BringAgainItem>(
  items: T[],
  companyByMedicineId: ReadonlyMap<string, string | null>,
): BringAgainCompanyGroup<T>[] {
  const pending = sortBringAgain(items).filter(
    (item) => item.status === "pending",
  );
  const groups = new Map<string, BringAgainCompanyGroup<T>>();
  pending.forEach((item, index) => {
    const raw = item.medicineId
      ? companyByMedicineId.get(item.medicineId)
      : null;
    const company = raw?.trim() ? raw.trim() : null;
    const key = company?.toLowerCase() ?? "";
    let group = groups.get(key);
    if (!group) {
      group = { company, items: [] };
      groups.set(key, group);
    }
    group.items.push({ item, serial: index + 1 });
  });
  return [...groups.values()].sort((a, b) => {
    if (a.company === null) return 1;
    if (b.company === null) return -1;
    return a.company.localeCompare(b.company, undefined, {
      sensitivity: "base",
    });
  });
}

/**
 * Is this database error just "migration 0056 has not been applied
 * yet"? The app ships before/with the migration, so a missing table
 * must read as an empty list, never a broken Restock page or POS.
 * 42P01 = undefined_table (Postgres), PGRST205 = table not found in
 * the PostgREST schema cache.
 */
export function isMissingBringAgainTable(error: {
  code?: string | null;
  message?: string | null;
} | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("bring_again_items") &&
    (message.includes("does not exist") ||
      message.includes("schema cache") ||
      message.includes("could not find"))
  );
}
