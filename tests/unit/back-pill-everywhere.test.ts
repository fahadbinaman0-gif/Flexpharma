import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * Circle back button everywhere (owner, 2026-12-31; pill before):
 * every sub-page back link is the one shared BackLink circle, labels
 * come from the EN/BN dictionary (no English-only "Back to …" text),
 * and destinations are unchanged.
 */
const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

const PAGES: Array<[string, string]> = [
  ["purchases/new", "/purchases"],
  ["purchases/[id]", "/purchases"],
  ["purchases/restock", "/purchases"],
  ["medicines/[id]", "/medicines"],
  ["medicines/[id]/edit", "/medicines/"],
  ["medicines/new", "/medicines"],
  ["medicines/catalog", "/medicines"],
  ["medicines/catalog/[id]", "/medicines/catalog"],
  ["medicines/import", "/medicines"],
  ["inventory/[id]", "/inventory"],
  ["pos/shifts", "/pos"],
  ["suppliers/new", "/suppliers"],
  ["suppliers/[id]", "/suppliers"],
  ["suppliers/[id]/edit", "/suppliers/"],
  ["sales/[id]", "/sales"],
  ["sales/[id]/invoice", "/pos"],
  ["customers/new", "/customers"],
  ["customers/[id]", "/customers"],
  ["customers/[id]/edit", "/customers/"],
  ["debtors", "/customers"],
  ["directory/brands", "/directory"],
  ["directory/brands/[brand]", "/directory/brands"],
  ["directory/generics", "/directory"],
  ["directory/generics/[name]", "/directory/generics"],
  ["directory/companies", "/directory"],
  ["directory/companies/[name]", "/directory/companies"],
  ["directory/forms", "/directory"],
  ["prescriptions/new", "/prescriptions"],
  ["prescriptions/[id]", "/prescriptions"],
  ["appointments/new", "/appointments"],
  ["appointments/[id]", "/appointments"],
  ["setup/[shelf]", "/setup"],
  ["expenses/new", "/expenses"],
  ["branches", "/settings/manage"],
  ["staff", "/settings/manage"],
];

describe("Back circle everywhere — professional", () => {
  it("every sub-page uses the shared BackLink circle to the same place", () => {
    for (const [page, href] of PAGES) {
      const src = read(`src/app/(dashboard)/${page}/page.tsx`);
      expect(src, page).toContain("BackLink");
      expect(src, page).toContain(href);
    }
    for (const page of ["forgot-password", "reset-password"]) {
      const src = read(`src/app/(auth)/${page}/page.tsx`);
      expect(src).toContain('<BackLink href="/login"');
      expect(src).toContain("t.auth.backToLogin");
    }
  });

  it("no English-only back label is left in any page", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walk(path.join(dir, e.name))
          : e.name.endsWith(".tsx")
            ? [path.join(dir, e.name)]
            : [],
      );
    for (const file of walk(path.join(root, "src/app"))) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/>\s*Back to [a-z]/);
      expect(src, file).not.toContain("← Back");
    }
  });

  it("new back labels exist in both languages", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    for (const key of [
      "backToSupplier",
      "backToCustomer",
      "backToMedicine",
      "backToExpenses",
      "backToManage",
    ]) {
      expect(dict.split(`${key}:`).length - 1, key).toBe(2);
    }
  });

  it("the circle itself is polished: tap target, press feel", () => {
    const back = read("src/components/layout/back-link.tsx");
    expect(back).toContain("size-12");
    expect(back).toContain("rounded-full");
    expect(back).toContain("bg-white text-slate-900");
    expect(back).toContain("dark:bg-slate-800 dark:text-white");
    expect(back).toContain("aria-label={label}");
    expect(back).toContain("active:scale-95");
    // The old labelled pill is gone for good.
    expect(back).not.toContain("rounded-[18px]");
    expect(back).not.toContain("variant");
    expect(back).toContain("shadow-[");
    // Fast (owner 2026-12-29): full-route prefetch before the tap
    // plus an instant pending spinner in the fixed-size circle.
    expect(back).toContain("prefetch={true}");
    expect(back).toContain("useLinkStatus");
    expect(back).toContain("animate-spin");
    expect(back).toContain("touch-manipulation");
  });
});
