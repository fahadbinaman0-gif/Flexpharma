import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  batchPricesSchema,
  posMedicineEditSchema,
} from "@/lib/validation/inventory";

describe("POS medicine edit", () => {
  const batchId = "33333333-3333-4333-8333-333333333333";
  const base = {
    medicineId: "11111111-1111-4111-8111-111111111111",
    brandName: "Amotid",
    genericName: "Amoxicillin",
    strength: "125 mg/5 ml",
    dosageForm: "Powder For Suspension",
    manufacturer: "",
    barcode: "",
    packSize: "",
    unit: "",
    minStock: 10,
    batches: {
      [batchId]: { sellingPrice: 120, purchasePrice: 0, quantity: 30, expiryDate: "2028-12-06" },
    },
  };

  it("accepts a medicine with its batch prices", () => {
    expect(posMedicineEditSchema.safeParse(base).success).toBe(true);
  });

  it("refuses a 0 selling price in a batch, but allows a 0 purchase price", () => {
    expect(
      posMedicineEditSchema.safeParse({
        ...base,
        batches: { [batchId]: { sellingPrice: 0, purchasePrice: 0, quantity: 30, expiryDate: "2028-12-06" } },
      }).success,
    ).toBe(false);
    expect(
      posMedicineEditSchema.safeParse({
        ...base,
        batches: { [batchId]: { sellingPrice: 120, purchasePrice: 0, quantity: 30, expiryDate: "2028-12-06" } },
      }).success,
    ).toBe(true);
    expect(
      batchPricesSchema.safeParse({
        batchId,
        sellingPrice: 0,
        purchasePrice: 10,
      }).success,
    ).toBe(false);
    expect(
      batchPricesSchema.safeParse({
        batchId,
        sellingPrice: 120,
        purchasePrice: 10,
      }).success,
    ).toBe(true);
  });

  it("refuses a missing brand name and a bad medicine id", () => {
    expect(
      posMedicineEditSchema.safeParse({ ...base, brandName: "  " }).success,
    ).toBe(false);
    expect(
      posMedicineEditSchema.safeParse({ ...base, medicineId: "not-a-uuid" })
        .success,
    ).toBe(false);
  });

  it("the counter shows a pencil button per medicine and opens the edit dialog", () => {
    const screen = readFileSync(
      path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
      "utf8",
    );
    expect(screen).toContain("Pencil");
    expect(screen).toContain("setEditingMedicine");
    expect(screen).toContain("PosMedicineEditDialog");
    expect(screen).toContain("router.refresh()");
    const dialog = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/sales/pos-medicine-edit-dialog.tsx",
      ),
      "utf8",
    );
    expect(dialog).toContain("listBatchesForMedicineAction");
    expect(dialog).toContain("updatePosMedicineAction");
    expect(dialog).toContain("posMedicineEditSchema");
    const page = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/pos/page.tsx"),
      "utf8",
    );
    expect(page).toContain("canEditMedicine");
    expect(page).toContain("canEditPrices");
  });

  it("the POS save updates without leaving the counter (no redirect)", () => {
    const actions = readFileSync(
      path.resolve(__dirname, "../../src/lib/server/inventory-actions.ts"),
      "utf8",
    );
    const start = actions.indexOf(
      "export async function updatePosMedicineAction",
    );
    expect(start).toBeGreaterThan(-1);
    const end = actions.indexOf("\nexport async function", start + 1);
    const fn = actions.slice(start, end === -1 ? undefined : end);
    expect(fn).toContain('need("medicines.manage")');
    expect(fn).toContain('need("inventory.manage")');
    expect(fn).toContain("requirePermission(permission)");
    expect(fn).toContain('revalidatePath("/pos")');
    expect(fn).not.toContain("redirect(");
    expect(actions).toContain("listBatchesForMedicineAction");
  });
});
