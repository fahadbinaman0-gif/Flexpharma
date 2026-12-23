import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, `../../${rel}`), "utf8");

/**
 * Guide page guard (owner, 2026-12-22): /guide is a public SEO
 * buying guide — proxy allowlist, sitemap, canonical metadata,
 * Article + FAQ schema from visible questions, EN+BN dictionary,
 * live starter price and catalog count, linked from footer and
 * landing FAQ. Honest copy only: dated market range, no vendor
 * names, no fake claims.
 */
describe("guide page", () => {
  it("exists, is public, and is in the sitemap", () => {
    expect(existsSync(path.resolve(__dirname, "../../src/app/(public)/guide/page.tsx"))).toBe(true);
    expect(read("src/proxy.ts")).toContain('"/guide"');
    expect(read("src/app/sitemap.ts")).toContain('path: "/guide"');
  });

  it("carries canonical metadata and Article + FAQ schema", () => {
    const page = read("src/app/(public)/guide/page.tsx");
    expect(page).toContain("generateMetadata");
    expect(page).toContain('path: "/guide"');
    expect(page).toContain(
      '"Pharmacy Software in Bangladesh: How to Choose (2026 Guide)"',
    );
    expect(page).toContain('"@type": "Article"');
    expect(page).toContain('"@type": "FAQPage"');
    // Live values, never hardcoded price/count in the page.
    expect(page).toContain("getPlanPrices");
    expect(page).toContain("getPublicCatalogCount");
    expect(page).not.toContain("৳499");
  });

  it("dictionary carries EN + BN guide copy with honest price range", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain(
      'title: "Pharmacy Software in Bangladesh: How to Choose"',
    );
    expect(dict).toContain("বাংলাদেশে ফার্মেসি সফটওয়্যার: কীভাবে বাছবেন");
    expect(dict).toContain("৳800–2,000");
    expect(dict).toContain("৳৮০০–২,০০০");
    expect(dict).toContain("{starter}");
    expect(dict).toContain("{catalog}");
    // No competitor names in visible copy.
    for (const name of ["PharmaDesk", "Nodibyte", "SoftoPharma", "PharmaPOS"]) {
      expect(dict).not.toContain(name);
    }
  });

  it("is linked from the footer and the landing FAQ", () => {
    expect(read("src/app/(public)/layout.tsx")).toContain('href="/guide"');
    expect(read("src/app/(public)/page.tsx")).toContain('href="/guide"');
  });
});
