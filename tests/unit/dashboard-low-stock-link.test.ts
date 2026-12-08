import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Low-stock drill-down (user, 2026-12-08): the dashboard "Low stock
 * items" card only showed the number, never which items. Clicking
 * it opens the Inventory list filtered to the same batches the
 * number counts — low + out of stock + expired.
 */
const dashboardPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/dashboard/page.tsx"),
  "utf8",
);
const kpiCard = readFileSync(
  path.resolve(__dirname, "../../src/components/dashboard/kpi-card.tsx"),
  "utf8",
);

describe("Dashboard low-stock card links to the list", () => {
  it("the low-stock card links to the attention filter", () => {
    expect(dashboardPage).toContain('href="/inventory?status=attention"');
    // The count it shows is low + out of stock + expired, so the
    // filter must be the same three statuses.
    expect(dashboardPage).toContain("stockSummary.low_stock +");
    expect(dashboardPage).toContain("stockSummary.out_of_stock +");
    expect(dashboardPage).toContain("stockSummary.expired");
  });

  it("KpiCard renders as a link only when href is set", () => {
    expect(kpiCard).toContain("href?: string");
    expect(kpiCard).toContain("if (!href) return card;");
    expect(kpiCard).toContain("href={href}");
    expect(kpiCard).toContain("aria-label={label}");
  });
});
