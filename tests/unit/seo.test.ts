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
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain(
      'metadataBase: new URL("https://flexpharma.bond")',
    );
    expect(layout).toContain('url: "https://flexpharma.bond"');
    expect(layout).toContain('siteName: "Flexpharma"');
    expect(layout).toContain("twitter: {");
  });

  it("every public page has its own canonical URL", () => {
    const pages: [string, string][] = [
      ["src/app/(public)/page.tsx", 'canonical: "/"'],
      ["src/app/(public)/pricing/page.tsx", 'canonical: "/pricing"'],
      ["src/app/(public)/faq/page.tsx", 'canonical: "/faq"'],
      ["src/app/(public)/contact/page.tsx", 'canonical: "/contact"'],
      ["src/app/(public)/privacy/page.tsx", 'canonical: "/privacy"'],
      ["src/app/(public)/terms/page.tsx", 'canonical: "/terms"'],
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
      '"Pricing — Flexpharma"',
    );
    expect(read("src/app/(public)/faq/page.tsx")).toContain(
      '"FAQ — Flexpharma"',
    );
  });

  it("the landing carries SoftwareApplication structured data", () => {
    const landing = read("src/app/(public)/page.tsx");
    expect(landing).toContain('type="application/ld+json"');
    expect(landing).toContain('"@type": "SoftwareApplication"');
    expect(landing).toContain('name: "Flexpharma"');
    expect(landing).toContain('"https://flexpharma.bond"');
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
    expect(sitemap).not.toContain("/dashboard");
    expect(sitemap).not.toContain("/settings");
    expect(sitemap).not.toContain("/admin");
    // No made-up last-modified date.
    expect(sitemap).not.toContain("lastModified");
  });

  it("robots.txt and sitemap.xml are public in the proxy allowlist", () => {
    const proxy = read("src/proxy.ts");
    expect(proxy).toContain('"/robots.txt"');
    expect(proxy).toContain('"/sitemap.xml"');
  });
});
