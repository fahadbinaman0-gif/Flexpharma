import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Flexpharma rename (2026-12-02): the software is called Flexpharma now,
 * with the clean no-line logo mark in the header, auth panel, onboarding
 * and sidebar, and as the favicon / Apple touch icon.
 *
 * The old name survives in exactly two places on purpose, both outside
 * this check: the Supabase migration file headers (append-only history
 * of what already ran) and the LOCALE_COOKIE value "pharmacyos-language"
 * (renaming it would reset every user's saved language). Neither is
 * user-facing.
 */
const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

const brandedFiles = [
  "src/app/layout.tsx",
  "src/app/globals.css",
  "src/app/(public)/layout.tsx",
  "src/app/(public)/page.tsx",
  "src/app/(public)/faq/page.tsx",
  "src/app/(public)/contact/page.tsx",
  "src/app/(public)/privacy/page.tsx",
  "src/app/(public)/terms/page.tsx",
  "src/app/(auth)/layout.tsx",
  "src/app/(onboarding)/layout.tsx",
  "src/app/(admin)/layout.tsx",
  "src/app/(admin)/admin/page.tsx",
  "src/components/layout/sidebar.tsx",
  "src/components/layout/app-shell.tsx",
  "src/lib/i18n/dictionary.ts",
];

describe("Flexpharma brand rename", () => {
  it("the old name is gone from every user-facing source file", () => {
    for (const rel of brandedFiles) {
      expect(read(rel), rel).not.toContain("PharmacyOS");
    }
  });

  it("the dictionary names the app Flexpharma in both languages", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain('appName: "Flexpharma"');
    expect(dictionary).toContain("Flexpharma is a simple management app");
    expect(dictionary).toContain("Flexpharma বাংলাদেশের");
  });

  it("the page title and footers say Flexpharma", () => {
    expect(read("src/app/layout.tsx")).toContain(
      "Flexpharma — Pharmacy Management for Bangladesh",
    );
    expect(read("src/components/layout/app-shell.tsx")).toContain(
      "Flexpharma — Manage Your Pharmacy. Simplify Your Business.",
    );
    expect(read("src/components/layout/sidebar.tsx")).toContain(
      "Flexpharma · v0.2.0",
    );
  });

  it("the root layout carries Open Graph and Twitter tags", () => {
    const rootLayout = read("src/app/layout.tsx");
    expect(rootLayout).toContain("openGraph");
    expect(rootLayout).toContain(
      "Flexpharma — Pharmacy Management for Bangladesh",
    );
    expect(rootLayout).toContain("https://flexpharma.bond");
    expect(rootLayout).toContain('siteName: "Flexpharma"');
    expect(rootLayout).toContain(
      "https://flexpharma.bond/flexpharma-mark.png",
    );
    expect(rootLayout).toContain('card: "summary"');
  });

  it("the Developer Panel says Flexpharma", () => {
    expect(read("src/app/(admin)/layout.tsx")).toContain("Developer Panel");
    expect(read("src/app/(admin)/layout.tsx")).toContain(
      "Flexpharma · Platform administration",
    );
    expect(read("src/app/(admin)/admin/page.tsx")).toContain(
      "Developer Panel",
    );
  });

  it("the logo mark shows in the header, auth panel, onboarding and sidebar", () => {
    for (const rel of [
      "src/app/(public)/layout.tsx",
      "src/app/(auth)/layout.tsx",
      "src/app/(onboarding)/layout.tsx",
      "src/components/layout/sidebar.tsx",
    ]) {
      expect(read(rel), rel).toContain('src="/flexpharma-mark.png"');
      expect(read(rel), rel).toContain('from "next/image"');
    }
  });

  it("the mark and icon files exist, and the old green-cross favicon is gone", () => {
    expect(existsSync(path.join(root, "public/flexpharma-mark.png"))).toBe(
      true,
    );
    expect(existsSync(path.join(root, "src/app/icon.png"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/apple-icon.png"))).toBe(true);
    expect(existsSync(path.join(root, "src/app/icon.svg"))).toBe(false);
  });
});
