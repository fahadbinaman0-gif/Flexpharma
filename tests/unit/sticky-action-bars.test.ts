import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const stockTake = readFileSync(
  join(process.cwd(), "src/components/stock-takes/stock-take-counting.tsx"),
  "utf8",
);
const purchase = readFileSync(
  join(process.cwd(), "src/components/purchases/purchase-form.tsx"),
  "utf8",
);
const moduleAccess = readFileSync(
  join(process.cwd(), "src/components/staff/module-access-form.tsx"),
  "utf8",
);

describe("stock take sticky action bar", () => {
  it("keeps progress and Apply visible while scrolling", () => {
    expect(stockTake).toContain("sticky bottom-3");
    expect(stockTake).toContain("safe-area-inset-bottom");
    expect(stockTake).toContain("countedProgress");
  });

  it("has exactly one Apply button, disabled until something is counted", () => {
    expect(stockTake.match(/\{s\.applyButton\}/g)).toHaveLength(1);
    expect(stockTake).toContain("disabled={summary.batchesCounted === 0}");
  });
});

describe("new purchase sticky action bar", () => {
  it("keeps count, total, Add item and save visible while scrolling", () => {
    expect(purchase).toContain("sticky bottom-3");
    expect(purchase).toContain("safe-area-inset-bottom");
    expect(purchase).toContain("itemCount");
    expect(purchase).toContain("linesTotalPaisa");
  });

  it("has exactly one Add item and one save button", () => {
    expect(purchase.match(/\{p\.addItem\}/g)).toHaveLength(1);
    expect(purchase.match(/p\.addPurchase/g)).toHaveLength(1);
    expect(purchase).toContain("disabled={isPending || mismatch !== null}");
  });
});

describe("module access sticky save bar", () => {
  it("keeps Save visible while scrolling the role cards", () => {
    expect(moduleAccess).toContain("sticky bottom-3");
    expect(moduleAccess).toContain("safe-area-inset-bottom");
    expect(moduleAccess).toContain("t.moduleAccess.title");
  });

  it("has exactly one Save button and shows the result in the bar", () => {
    expect(moduleAccess.match(/type="submit"/g)).toHaveLength(1);
    expect(moduleAccess.match(/t\.common\.save\b/g)).toHaveLength(1);
    expect(moduleAccess).toContain('role="alert"');
    expect(moduleAccess).toContain('role="status"');
    expect(moduleAccess).toContain("disabled={isPending}");
  });
});
