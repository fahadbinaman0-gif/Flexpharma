import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

/**
 * Static guard for the R4 polish pass: status pills on the lists and
 * detail pages, a returns-aware Due on the purchases list, translated
 * detail pages, icons on the reports hub, and the split-screen auth
 * layout. The live check proves the pages render; this only proves
 * the pieces shipped.
 */
describe("R4 polish", () => {
  it("badge has a destructive variant for returned/reversed states", () => {
    expect(read("src/components/ui/badge.tsx")).toContain("destructive:");
  });

  it("sales list shows the status as a badge", () => {
    // The table moved into SalesLiveSearch when search was added;
    // the badge still renders on every sales row.
    const list = read("src/components/sales/sales-live-search.tsx");
    expect(list).toContain("<Badge");
    expect(list).toContain('"destructive"');
  });

  it("purchases list shows the status as a badge and a returns-aware due", () => {
    const page = read("src/app/(dashboard)/purchases/page.tsx");
    expect(page).toContain("<Badge");
    expect(page).toContain("listPurchaseReturnTotals()");
    expect(page).toContain("returnTotals.get(purchase.id)");
    expect(page).toContain("text-red-700");
  });

  it("purchase return totals are summed per purchase in one query", () => {
    const returns = read("src/lib/server/returns.ts");
    expect(returns).toContain("listPurchaseReturnTotals");
    expect(returns).toContain('from("purchase_returns")');
  });

  it("sale detail uses the dictionary, not hardcoded English labels", () => {
    const page = read("src/app/(dashboard)/sales/[id]/page.tsx");
    for (const label of [
      "Back to sales",
      '"Walk-in"',
      "Unit price",
      "Line total",
      "No payments recorded for this sale.",
      "Reverse sale",
    ]) {
      expect(page).not.toContain(label);
    }
    expect(page).toContain("t.sales.backToSales");
    expect(page).toContain("t.sales.reverseNote");
    expect(page).toContain("t.sales.reverseSale");
    expect(page).toContain("<Badge");
  });

  it("purchase detail uses the dictionary, not hardcoded English labels", () => {
    const page = read("src/app/(dashboard)/purchases/[id]/page.tsx");
    for (const label of [
      "Back to purchases",
      "Confirm purchase",
      "Reverse purchase",
      "No payments recorded yet.",
    ]) {
      expect(page).not.toContain(label);
    }
    expect(page).toContain("t.purchases.backToPurchases");
    expect(page).toContain("t.purchases.confirmNote");
    expect(page).toContain("t.purchases.reverseNote");
    expect(page).toContain("<Badge");
  });

  it("reports hub gives each report link an icon", () => {
    const page = read("src/app/(dashboard)/reports/page.tsx");
    expect(page).toContain("icon={link.icon}");
    expect(page).toContain("TrendingUp");
    expect(page).toContain("CalendarClock");
  });

  it("auth layout is a split screen with the brand panel", () => {
    const layout = read("src/app/(auth)/layout.tsx");
    // The panel is brand-950, not brand-700: brand-700 lightens in
    // dark mode (it is a text step there), and this panel carries
    // white text — brand-950 is deep navy in both themes.
    expect(layout).toContain("bg-brand-950");
    expect(layout).toContain("t.auth.brandPoint1");
    expect(layout).toContain("lg:grid-cols-2");
    expect(layout).toContain("lg:hidden");
  });

  it("auth layout allows its blocking cookie read (instant = false)", () => {
    // Cache Components forbids `export const dynamic` and makes a
    // bare connection() in a layout fail the build; instant = false
    // is the supported way to let the layout read the cookie.
    const layout = read("src/app/(auth)/layout.tsx");
    expect(layout).toContain("export const instant = false");
    expect(layout).not.toContain('export const dynamic');
  });
});
