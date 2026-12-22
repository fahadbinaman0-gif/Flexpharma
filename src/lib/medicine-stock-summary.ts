/**
 * Per-medicine stock summary for the Medicines list/detail
 * (owner 2026-12-20: professional + improve). Pure aggregation
 * over the batches the page already loads — sellable stock is
 * unexpired units only (expired stock can never be sold), the
 * price shown is the FEFO batch's selling price, and the expiry
 * shown is the nearest unexpired batch with stock.
 */

export type MedicineStockStatus =
  | "ok"
  | "low"
  | "out"
  | "expiring"
  | "expired";

export type MedicineStockSummary = {
  /** Unexpired units on hand. */
  stock: number;
  /** Units sitting in expired batches. */
  expiredStock: number;
  batchCount: number;
  /** FEFO selling price per piece, null when nothing sellable. */
  unitPrice: number | null;
  /** Nearest unexpired expiry with stock (YYYY-MM-DD). */
  nearestExpiry: string | null;
  status: MedicineStockStatus;
};

type BatchLike = {
  medicine_id: string;
  expiry_date: string;
  selling_price: number;
  quantity_on_hand: number;
};

function addDaysISO(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function summarizeMedicineStock(
  medicines: { id: string; min_stock: number }[],
  batches: BatchLike[],
  todayISO: string,
): Record<string, MedicineStockSummary> {
  const soonISO = addDaysISO(todayISO, 30);
  const byMedicine = new Map<string, BatchLike[]>();
  for (const batch of batches) {
    const list = byMedicine.get(batch.medicine_id) ?? [];
    list.push(batch);
    byMedicine.set(batch.medicine_id, list);
  }

  const summaries: Record<string, MedicineStockSummary> = {};
  for (const medicine of medicines) {
    const own = (byMedicine.get(medicine.id) ?? [])
      .slice()
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    let stock = 0;
    let expiredStock = 0;
    let unitPrice: number | null = null;
    let nearestExpiry: string | null = null;
    for (const batch of own) {
      if (batch.quantity_on_hand <= 0) continue;
      if (batch.expiry_date < todayISO) {
        expiredStock += batch.quantity_on_hand;
        continue;
      }
      stock += batch.quantity_on_hand;
      if (unitPrice === null) {
        unitPrice = batch.selling_price;
        nearestExpiry = batch.expiry_date;
      }
    }
    const status: MedicineStockStatus =
      expiredStock > 0 && stock === 0
        ? "expired"
        : stock === 0
          ? "out"
          : nearestExpiry !== null && nearestExpiry <= soonISO
            ? "expiring"
            : stock <= (medicine.min_stock ?? 10)
              ? "low"
              : "ok";
    summaries[medicine.id] = {
      stock,
      expiredStock,
      batchCount: own.length,
      unitPrice,
      nearestExpiry,
      status,
    };
  }
  return summaries;
}
