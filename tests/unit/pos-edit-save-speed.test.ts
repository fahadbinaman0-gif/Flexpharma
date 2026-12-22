import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const actions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/inventory-actions.ts"),
  "utf8",
);
const start = actions.indexOf("export async function updatePosMedicineAction");
const end = actions.indexOf("\n/**\n * Remove a batch", start);
const fn = actions.slice(start, end);

describe("POS edit save speed (owner 2026-12-20)", () => {
  it("validates before any database trip", () => {
    expect(fn.indexOf("medicineSchema.safeParse")).toBeLessThan(
      fn.indexOf("Promise.all"),
    );
    expect(fn.indexOf("batchPricesUpdateSchema.safeParse")).toBeLessThan(
      fn.indexOf("Promise.all"),
    );
  });
  it("checks run in one parallel stage, batches in one query", () => {
    expect(fn).toContain("await Promise.all([");
    expect(fn).toContain('.in("id", batchIds)');
    expect(fn).not.toContain("getBatch(");
  });
  it("only changed rows write, all writes parallel", () => {
    expect(fn).toContain("Object.keys(patch).length > 0");
    expect(fn).toContain("await Promise.all(writes)");
  });
  it("returns updated rows; POS applies locally, no page refetch", () => {
    expect(fn).toContain("medicine: updatedMedicine");
    expect(fn).toContain('revalidatePath("/pos")');
    expect(fn).not.toContain('revalidatePath("/inventory")');
    const screen = readFileSync(
      path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
      "utf8",
    );
    expect(screen).toContain("setEditedSellable");
    expect(screen).toContain("onSaved={(medicine, batches)");
  });
  it("dialog batch list is one scoped query, not all batches", () => {
    const listStart = actions.indexOf("listBatchesForMedicineAction");
    const listFn = actions.slice(listStart, start);
    expect(listFn).toContain('.eq("medicine_id", medicineId)');
    expect(listFn).not.toContain("listBatches()");
  });
});
