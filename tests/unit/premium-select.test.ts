import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(full);
    return e.name.endsWith(".tsx") ? [full] : [];
  });
}

describe("PremiumSelect app-wide (owner, 2026-12-30)", () => {
  it("no native select element remains anywhere in src", () => {
    const offenders = tsxFiles(path.join(root, "src")).filter((f) =>
      /<select[\s>]/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("picker sheet is dark-aware with search + chip grid", () => {
    const c = read("src/components/ui/premium-select.tsx");
    expect(c).toContain("dark:bg-slate-900");
    expect(c).toContain("dark:text-white");
    expect(c).toContain("chipGrid");
    expect(c).toContain("aria-haspopup=\"listbox\"");
    expect(c).toContain("min-w-0");
  });
});
