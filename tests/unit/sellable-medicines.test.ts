import { describe, expect, it } from "vitest";
import { summarizeSellable } from "@/lib/server/sales";
import type { BatchWithMedicine } from "@/lib/server/inventory";
import type { MedicineRow } from "@/lib/supabase/database.types";

function medicine(id: string, brand: string): MedicineRow {
  return {
    id,
    organization_id: "org-1",
    brand_name: brand,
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
  medicineId: string,
  batchNo: string,
  expiry: string,
  qty: number,
  price: number,
): BatchWithMedicine {
  return {
    id,
    organization_id: "org-1",
    branch_id: "branch-1",
    medicine_id: medicineId,
    batch_no: batchNo,
    expiry_date: expiry,
    purchase_price: price - 5,
    selling_price: price,
    quantity_on_hand: qty,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    medicines: {
      brand_name: "",
      generic_name: null,
      strength: null,
      dosage_form: null,
    },
  } as unknown as BatchWithMedicine;
}

describe("summarizeSellable", () => {
  const today = "2026-12-01";

  it("sums stock across batches and takes price + batch from the earliest expiry", () => {
    const meds = [medicine("m1", "Paracetamol")];
    // Batches arrive expiry-first, as listBatches provides them.
    const batches = [
      batch("b2", "m1", "B-EARLY", "2026-12-31", 10, 30),
      batch("b1", "m1", "B-LATE", "2027-06-01", 40, 35),
    ];
    const [entry] = summarizeSellable(meds, batches, today);
    expect(entry.availableQty).toBe(50);
    expect(entry.unitPrice).toBe(30);
    expect(entry.fefoBatch).toEqual({
      batchNo: "B-EARLY",
      expiryDate: "2026-12-31",
      qty: 10,
      // Purchase price rides with the FEFO batch so the POS can
      // warn when a sale goes below cost (batch helper: cost is
      // price - 5).
      purchasePrice: 25,
    });
  });

  it("skips expired batches and empty batches", () => {
    const meds = [medicine("m1", "Paracetamol")];
    const batches = [
      batch("b1", "m1", "B-EXP", "2026-11-30", 100, 30),
      batch("b2", "m1", "B-EMPTY", "2027-01-01", 0, 30),
      batch("b3", "m1", "B-OK", "2027-01-01", 5, 32),
    ];
    const [entry] = summarizeSellable(meds, batches, today);
    expect(entry.availableQty).toBe(5);
    expect(entry.unitPrice).toBe(32);
    expect(entry.fefoBatch?.batchNo).toBe("B-OK");
  });

  it("excludes medicines with no sellable stock", () => {
    const meds = [medicine("m1", "A"), medicine("m2", "B")];
    const batches = [batch("b1", "m1", "B-OK", "2027-01-01", 3, 10)];
    const result = summarizeSellable(meds, batches, today);
    expect(result.map((r) => r.medicine.id)).toEqual(["m1"]);
  });
});
