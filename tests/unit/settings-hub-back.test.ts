import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Settings hub cards + back button professional (owner, 2026-12-19):
 * grouped hub with real chips (plan name, language), and one shared
 * pill back button on Settings sub-pages, Reports sub-pages and the
 * stock-take page.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Settings hub + back button — professional", () => {
  it("the back button is one shared pill with arrow circle", () => {
    const back = read("src/components/layout/back-link.tsx");
    expect(back).toContain("rounded-[18px] border border-teal-100");
    expect(back).toContain("ArrowLeft");
    expect(back).toContain("min-h-12");
    expect(back).toContain("bg-gradient-to-br from-teal-400 via-brand-600 to-brand-800");
    expect(back).toContain("active:scale-[0.97]");
    expect(back).toContain("prefetch={true}");
    const settings = read("src/components/settings/back-to-settings-link.tsx");
    expect(settings).toContain("BackLink");
    expect(settings).toContain('href="/settings"');
    expect(settings).toContain("backToSettings");
  });

  it("every Settings sub-page uses the back pill", () => {
    for (const name of [
      "profile",
      "account",
      "password",
      "preferences",
      "subscription",
      "manage",
      "invoice",
    ]) {
      expect(
        read(`src/app/(dashboard)/settings/${name}/page.tsx`),
      ).toContain("BackToSettingsLink");
    }
  });

  it("Reports sub-pages and stock take use the same pill", () => {
    for (const name of [
      "sales",
      "profit",
      "purchases",
      "stock",
      "expiry",
      "suppliers",
    ]) {
      const page = read(`src/app/(dashboard)/reports/${name}/page.tsx`);
      expect(page).toContain('BackLink href="/reports"');
      expect(page).toContain("t.reports.backToReports");
    }
    expect(read("src/app/(dashboard)/stock-takes/[id]/page.tsx")).toContain(
      'BackLink href="/stock-takes"',
    );
  });

  it("the hub is grouped, subscription featured with real plan chip", () => {
    const hub = read("src/components/settings/settings-hub.tsx");
    expect(hub).toContain("hubPharmacyGroup");
    expect(hub).toContain("accountSection");
    expect(hub).toContain('variant="featured"');
    expect(hub).toContain("planName");
    expect(hub).toContain('locale === "bn" ? "BN" : "EN"');
    expect(hub).not.toContain("Description");
    const page = read("src/app/(dashboard)/settings/page.tsx");
    expect(page).toContain("getMyPlan");
    expect(page).toContain("PLANS[");
    expect(page).toContain("planName = null");
  });

  it("hub card finish is richer: gradient icon, chevron circle", () => {
    const card = read("src/components/layout/hub-link-card.tsx");
    expect(card).toContain("bg-gradient-to-br");
    expect(card).toContain("ring-1 ring-inset");
    expect(card).toContain("group-hover:bg-brand-700");
  });
});
