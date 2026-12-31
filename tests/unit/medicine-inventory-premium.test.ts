import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Medicine + Inventory premium (owner, 2026-12-30)", () => {
  it("inventory subtitle is short, plain oldest-batch wording EN+BN", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain('subtitle: "Batch-wise stock."');
    expect(dict).toContain('subtitle: "ব্যাচ অনুযায়ী স্টক।"');
    expect(dict).toContain(
      "Oldest batch sells first. Expired stock is never sold.",
    );
    expect(dict).toContain(
      "আগের ব্যাচ আগে বিক্রি হয়। মেয়াদোত্তীর্ণ স্টক বিক্রি হয় না।",
    );
    expect(dict).not.toContain("FEFO");
    expect(dict).not.toContain("Expiry suggestion");
    expect(dict).not.toContain("মেয়াদের পরামর্শ");
  });

  it("inventory page: short subtitle, counts + plain note in hero", () => {
    const page = read("src/app/(dashboard)/inventory/page.tsx");
    expect(page).toContain("description={t.pages.inventory.description}");
    expect(page).toContain("PREMIUM_HERO");
    expect(page).toContain("{t.inventory.fefoNote}");
    expect(page).not.toContain("batchesMany\n        }, ${totalStock}");
  });

  it("premium surfaces flip in dark mode (no white card, invisible text)", () => {
    const styles = read("src/components/inventory/premium-styles.ts");
    expect(styles).toContain("dark:from-slate-900");
    expect(styles).toContain("dark:text-white");
    expect(styles).toContain("dark:bg-slate-900");
    expect(styles).toContain("min-w-0");
    for (const rel of [
      "src/components/medicines/medicine-live-search.tsx",
      "src/components/inventory/inventory-batch-list.tsx",
      "src/app/(dashboard)/medicines/[id]/page.tsx",
      "src/app/(dashboard)/inventory/[id]/page.tsx",
      "src/components/inventory/medicine-form.tsx",
      "src/components/inventory/batch-form.tsx",
      "src/components/inventory/adjustment-form.tsx",
    ]) {
      expect(read(rel), rel).toContain("premium-styles");
    }
  });
});
