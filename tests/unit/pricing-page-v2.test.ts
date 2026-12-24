import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/(public)/pricing/page.tsx", "utf8");

describe("pricing page premium v2 (owner 2026-12-23)", () => {
  it("compact gradient hero without starting-from price panel, inline chips", () => {
    expect(page).toContain("from-brand-700 via-brand-900 to-brand-950");
    expect(page).not.toContain("formatBDTNumber(prices.starter, locale)");
    expect(page).toContain("t.landing.pricingChipNoCard");
    expect(page).not.toContain("py-10 text-center");
  });

  it("icon-tile plan cards, featured Professional, limit rows", () => {
    expect(page).toContain("PLAN_ICONS");
    expect(page).toContain("Crown");
    expect(page).toContain("t.landing.pricingRowUsers");
    expect(page).toContain("t.landing.pricingRowMedicines");
    expect(page).toContain("t.landing.pricingRowBranches");
    expect(page).toContain("ring-brand-400/60");
  });

  it("icon included grid, register CTA kept", () => {
    expect(page).toContain("ShoppingCart");
    expect(page).toContain("WifiOff");
    expect(page).toContain('href="/register"');
  });
});
