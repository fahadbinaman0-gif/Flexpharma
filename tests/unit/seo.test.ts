import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, `../../${rel}`), "utf8");

/**
 * Static guard — Flexpharma SEO (user, 2026-12-10): the public
 * pages carry canonical URLs, the landing carries structured data,
 * and robots.txt + sitemap.xml exist and are reachable without a
 * session. The app itself is never indexed: the proxy already sends
 * visitors to login, and robots.txt disallows every app route.
 */
describe("Flexpharma SEO", () => {
  it("the root metadata points at flexpharma.bond", () => {
    // Shared SEO identity lives in src/lib/seo.ts (owner 2026-12-22).
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("rootMetadata");
    const seo = read("src/lib/seo.ts");
    expect(seo).toContain('SITE_URL = "https://flexpharma.bond"');
    expect(seo).toContain(
      '"Flexpharma — Pharmacy Management Software in Bangladesh"',
    );
    expect(seo).toContain('"Flex Pharma"');
    expect(seo).toContain("ওষুধের দোকান সফটওয়্যার");
    expect(seo).toContain("twitter:");
    expect(seo).toContain("NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION");
    // No invented verification token in code.
    expect(seo).not.toMatch(/google:\s*"/);
  });

  it("every public page has its own canonical URL", () => {
    const pages: [string, string][] = [
      ["src/app/(public)/page.tsx", 'path: "/"'],
      ["src/app/(public)/pricing/page.tsx", 'path: "/pricing"'],
      ["src/app/(public)/faq/page.tsx", 'path: "/faq"'],
      ["src/app/(public)/contact/page.tsx", 'path: "/contact"'],
      ["src/app/(public)/privacy/page.tsx", 'path: "/privacy"'],
      ["src/app/(public)/terms/page.tsx", 'path: "/terms"'],
    ];
    for (const [file, canonical] of pages) {
      // Pricing uses generateMetadata so its description carries the
      // editable plan prices (owner, 2026-12-19).
      expect(read(file)).toMatch(
        /export const metadata: Metadata|export async function generateMetadata/,
      );
      expect(read(file)).toContain(canonical);
    }
    // The sub-pages carry their own titles, not the landing's.
    expect(read("src/app/(public)/pricing/page.tsx")).toContain(
      '"Pharmacy Software Pricing in Bangladesh"',
    );
    expect(read("src/app/(public)/faq/page.tsx")).toContain(
      '"FAQ — Pharmacy Management Software"',
    );
  });

  it("the landing carries SoftwareApplication structured data", () => {
    const landing = read("src/app/(public)/page.tsx");
    expect(landing).toContain('type="application/ld+json"');
    expect(landing).toContain('"@type": "SoftwareApplication"');
    expect(landing).toContain('"@type": "Organization"');
    expect(landing).toContain('"@type": "WebSite"');
    expect(landing).toContain('"@type": "FAQPage"');
    expect(read("src/app/(public)/faq/page.tsx")).toContain("FAQPage");
    // Owner H1 (2026-12-23): "Manage your pharmacy, simplify your
    // business." — brand + keyword stay in SEO title/meta/schema.
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain('heroTitleStart: "Manage your pharmacy,"');
    expect(dict).toContain('heroTitleHighlight: "simplify your business."');
    expect(read("src/lib/seo.ts")).toContain(
      "Flexpharma — Pharmacy Management Software in Bangladesh",
    );
    expect(landing).toContain('name: "Flexpharma"');
    expect(landing).toContain("SITE_URL");
    // The offer price comes from PLANS, never hardcoded (the
    // landing test forbids literal prices in this file).
    expect(landing).toContain("Math.min(");
    expect(landing).toContain("prices[code]");
    expect(landing).not.toContain('price: "499"');
    expect(landing).toContain('priceCurrency: "BDT"');
    // No social links: the Facebook/Instagram pages are not opened
    // yet, so there is nothing true to list.
    expect(landing).not.toContain("sameAs");
  });

  it("robots.txt allows the public pages and blocks the app", () => {
    expect(
      existsSync(path.resolve(__dirname, "../../src/app/robots.ts")),
    ).toBe(true);
    const robots = read("src/app/robots.ts");
    expect(robots).toContain(
      'sitemap: "https://flexpharma.bond/sitemap.xml"',
    );
    for (const blocked of [
      '"/dashboard"',
      '"/settings"',
      '"/admin"',
      '"/login"',
      '"/register"',
      '"/pos"',
      '"/i"',
    ]) {
      expect(robots).toContain(blocked);
    }
    // The public pages are not in the disallow list.
    expect(robots).not.toContain('"/pricing"');
    expect(robots).not.toContain('"/faq"');
  });

  it("sitemap.xml lists only the public pages", () => {
    expect(
      existsSync(path.resolve(__dirname, "../../src/app/sitemap.ts")),
    ).toBe(true);
    const sitemap = read("src/app/sitemap.ts");
    for (const page of ["", "/pricing", "/faq", "/contact", "/privacy", "/terms"]) {
      expect(sitemap).toContain(`"${page}"`);
    }
    expect(sitemap).not.toContain('"/dashboard"');
    expect(sitemap).not.toContain('"/settings"');
    expect(sitemap).not.toContain('"/admin"');
    // No made-up last-modified date.
    expect(sitemap).not.toContain("lastModified");
  });

  it("robots.txt and sitemap.xml are public in the proxy allowlist", () => {
    const proxy = read("src/proxy.ts");
    expect(proxy).toContain('"/robots.txt"');
    expect(proxy).toContain('"/sitemap.xml"');
  });
});

describe("Flexpharma SEO near terms", () => {
  it("alternate names and misspellings are declared honestly", () => {
    const seo = read("src/lib/seo.ts");
    for (const term of [
      '"Flex Pharma"',
      '"FlexPharma BD"',
      '"Flexpharma Bangladesh"',
      '"flexfarma"',
      '"pharmacy software BD"',
      '"farmacy software"',
      '"ফার্মেসি সফটওয়্যার"',
      '"ওষুধের দোকানের সফটওয়্যার"',
    ]) {
      expect(seo).toContain(term);
    }
    const landing = read("src/app/(public)/page.tsx");
    expect(landing).toContain("alternateName: SITE_ALTERNATE_NAMES");
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain('faqQ0: "What is Flexpharma?"');
    expect(dict).toContain('faqQ0: "Flexpharma কী?"');
    expect(read("src/app/(public)/faq/page.tsx")).toContain(
      '"What is Flexpharma?"',
    );
  });
});

describe("Flexpharma generic-search SEO (owner, 2026-12-26)", () => {
  it("generic search words live in hidden keywords, not visible copy", () => {
    const seo = read("src/lib/seo.ts");
    for (const term of [
      '"pharmacy software"',
      '"pharmacy management"',
      '"pharma software"',
      '"Bangladeshi pharmacy app"',
      '"pharmacy POS Bangladesh"',
      '"medicine shop software"',
      '"drug store software BD"',
      '"pharmacy billing software Bangladesh"',
      '"ফার্মেসি সফটওয়্যার"',
      '"ওষুধের দোকানের সফটওয়্যার"',
    ]) {
      expect(seo).toContain(term);
    }
  });

  it("the pharmacy-software page is public, canonical and in the sitemap", () => {
    const page = read("src/app/(public)/pharmacy-software-bangladesh/page.tsx");
    expect(page).toContain('path: "/pharmacy-software-bangladesh"');
    expect(page).toContain("Pharmacy Software in Bangladesh");
    expect(page).toContain("FAQPage");
    expect(read("src/proxy.ts")).toContain('"/pharmacy-software-bangladesh"');
    expect(read("src/app/sitemap.ts")).toContain(
      '"/pharmacy-software-bangladesh"',
    );
    // Internal links from landing and footer.
    expect(read("src/app/(public)/page.tsx")).toContain(
      'href="/pharmacy-software-bangladesh"',
    );
    expect(read("src/app/(public)/layout.tsx")).toContain(
      '"/pharmacy-software-bangladesh"',
    );
  });
});
