import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Dues premium view (owner, 2026-12-30)", () => {
  it("page uses the shared premium view, behaviour unchanged", () => {
    const page = read("src/app/(dashboard)/debtors/page.tsx");
    expect(page).toContain("DebtorsView");
    expect(page).toContain("listDebtors");
    expect(page).toContain("filterDebtors");
  });

  it("cards flip in dark mode (no white card, invisible text)", () => {
    const view = read("src/components/customers/debtors-view.tsx");
    expect(view).not.toContain("bg-[linear-gradient(160deg,#ffffff");
    expect(view).toContain("dark:from-slate-900");
    expect(view).toContain("dark:text-white");
    expect(view).toContain("min-w-0");
  });
});
