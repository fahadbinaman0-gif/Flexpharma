import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
import { listBatches, listMedicines } from "@/lib/server/inventory";
import { listSuppliers } from "@/lib/server/purchases";
import {
  buildRestockItems,
  groupRestockItems,
  HISTORY_DAYS,
  type RestockSupplierGroup,
} from "@/lib/restock";
import type { MedicineRow } from "@/lib/supabase/database.types";

/**
 * Restock planner reads (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id. RLS
 * enforces the same scope in the database.
 *
 * The plan is computed from real data only:
 * - Sellable on-hand and minimum stock come from the pharmacy's own
 *   medicines and batches (unexpired batches only).
 * - Units sold come from completed sales in the last HISTORY_DAYS
 *   days, with returned units subtracted (sale_items has no
 *   organization column, so the join filters through its sale).
 * - The supplier for a medicine is the supplier of its most recent
 *   purchase — the app stores no supplier link on medicines or
 *   batches, so purchase history is the only honest source. A
 *   medicine never bought from a recorded supplier is unassigned.
 * - Prices come from the latest batch; the shared catalog reference
 *   price is only a fallback when the latest batch price is 0.
 */

const PAGE_SIZE = 1000;

type SaleItemWithSale = {
  medicine_id: string;
  quantity: number;
  quantity_returned: number;
  sales: { organization_id: string; created_at: string; status: string };
};

async function loadUnitsSold(
  organizationId: string,
  medicineIds: string[],
  sinceISO: string,
): Promise<Map<string, number>> {
  const sold = new Map<string, number>();
  if (medicineIds.length === 0) return sold;
  const supabase = await createClient();
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("sale_items")
      .select(
        "medicine_id, quantity, quantity_returned, sales!inner(organization_id, created_at, status)",
      )
      .in("medicine_id", medicineIds)
      .eq("sales.organization_id", organizationId)
      .eq("sales.status", "completed")
      .gte("sales.created_at", sinceISO)
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    for (const row of data as unknown as SaleItemWithSale[]) {
      const net =
        Number(row.quantity) - Number(row.quantity_returned ?? 0);
      if (net > 0) {
        sold.set(row.medicine_id, (sold.get(row.medicine_id) ?? 0) + net);
      }
    }
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return sold;
}

type PurchaseItemWithPurchase = {
  medicine_id: string;
  purchases: {
    supplier_id: string;
    created_at: string;
    organization_id: string;
  };
};

async function loadLastSuppliers(
  organizationId: string,
  medicineIds: string[],
): Promise<Map<string, string>> {
  const last = new Map<string, string>();
  if (medicineIds.length === 0) return last;
  const supabase = await createClient();
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("purchase_items")
      .select(
        "medicine_id, purchases!inner(supplier_id, created_at, organization_id)",
      )
      .in("medicine_id", medicineIds)
      .eq("purchases.organization_id", organizationId)
      .order("created_at", {
        referencedTable: "purchases",
        ascending: false,
      })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    // Rows arrive newest-purchase-first, so the first row seen for a
    // medicine is its most recent supplier.
    for (const row of data as unknown as PurchaseItemWithPurchase[]) {
      if (!last.has(row.medicine_id)) {
        last.set(row.medicine_id, row.purchases.supplier_id);
      }
    }
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return last;
}

type CatalogPriceRow = {
  brand_name: string;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  retail_price: number | null;
};

/** Same field match as catalogAlreadyAdded: brand + generic + strength + form + maker. */
function catalogPriceFor(
  medicine: MedicineRow,
  rows: CatalogPriceRow[],
): number | undefined {
  const norm = (value: string | null): string =>
    (value ?? "").trim().toLowerCase();
  const found = rows.find(
    (row) =>
      norm(row.brand_name) === norm(medicine.brand_name) &&
      norm(row.generic_name) === norm(medicine.generic_name) &&
      norm(row.strength) === norm(medicine.strength) &&
      norm(row.dosage_form) === norm(medicine.dosage_form) &&
      norm(row.manufacturer) === norm(medicine.manufacturer) &&
      row.retail_price !== null &&
      Number(row.retail_price) > 0,
  );
  return found ? Number(found.retail_price) : undefined;
}

async function loadCatalogPrices(
  medicines: MedicineRow[],
): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  if (medicines.length === 0) return prices;
  const brands = [...new Set(medicines.map((m) => m.brand_name))];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicine_catalog")
    .select(
      "brand_name, generic_name, strength, dosage_form, manufacturer, retail_price",
    )
    .in("brand_name", brands);
  if (error || !data) return prices;
  const rows = data as unknown as CatalogPriceRow[];
  for (const medicine of medicines) {
    const price = catalogPriceFor(medicine, rows);
    if (price !== undefined) prices.set(medicine.id, price);
  }
  return prices;
}

export async function getRestockPlan(): Promise<RestockSupplierGroup[]> {
  const { organization } = await requireMembership();
  const [medicines, batches] = await Promise.all([
    listMedicines(),
    listBatches(),
  ]);
  const today = todayDhakaISO();
  const empty = {
    unitsSoldByMedicine: new Map<string, number>(),
    lastSupplierByMedicine: new Map<string, string>(),
    catalogPriceByMedicine: new Map<string, number>(),
  };
  // First pass (no sales data yet) only decides which medicines are
  // low stock — sales and suppliers never change inclusion.
  const lowStock = buildRestockItems({
    medicines,
    batches,
    ...empty,
    today,
  });
  if (lowStock.length === 0) return [];
  const medicineIds = lowStock.map((item) => item.medicineId);
  const sinceISO = new Date(
    Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const [unitsSold, lastSuppliers] = await Promise.all([
    loadUnitsSold(organization.id, medicineIds, sinceISO),
    loadLastSuppliers(organization.id, medicineIds),
  ]);
  // Catalog reference price only for medicines whose latest batch
  // carries no usable price (purchase or selling price is 0).
  const batchesByMedicine = new Map<string, typeof batches>();
  for (const batch of batches) {
    const list = batchesByMedicine.get(batch.medicine_id) ?? [];
    list.push(batch);
    batchesByMedicine.set(batch.medicine_id, list);
  }
  const needCatalog = medicines.filter((medicine) => {
    if (!medicineIds.includes(medicine.id)) return false;
    const list = batchesByMedicine.get(medicine.id) ?? [];
    if (list.length === 0) return true;
    const latest = [...list].sort((a, b) =>
      a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
    )[0];
    return (
      Number(latest.purchase_price) <= 0 ||
      Number(latest.selling_price) <= 0
    );
  });
  const catalogPrices = await loadCatalogPrices(needCatalog);
  const items = buildRestockItems({
    medicines,
    batches,
    unitsSoldByMedicine: unitsSold,
    lastSupplierByMedicine: lastSuppliers,
    catalogPriceByMedicine: catalogPrices,
    today,
  });
  // Only active suppliers can receive a new purchase; a medicine
  // whose last supplier was deactivated falls back to unassigned.
  const suppliers = await listSuppliers();
  const activeIds = new Set(suppliers.map((s) => s.id));
  const names = new Map(suppliers.map((s) => [s.id, s.name]));
  const assigned = items.map((item) =>
    item.lastSupplierId !== null && activeIds.has(item.lastSupplierId)
      ? item
      : { ...item, lastSupplierId: null },
  );
  return groupRestockItems(assigned, names);
}
