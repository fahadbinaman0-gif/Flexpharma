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

describe("PremiumSelect native + premium box (owner, 2026-12-31)", () => {
  it("the only native select element lives in premium-select.tsx", () => {
    const offenders = tsxFiles(path.join(root, "src"))
      .filter((f) => /<select[\s>]/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual(["src/components/ui/premium-select.tsx"]);
  });

  it("custom sheet picker is gone; native sheet + premium box remain", () => {
    const c = read("src/components/ui/premium-select.tsx");
    expect(c).toContain("<select");
    expect(c).toContain("appearance-none");
    expect(c).not.toContain("aria-haspopup");
    expect(c).not.toContain("chipGrid");
    expect(c).not.toContain("role=\"listbox\"");
  });

  it("box is dark-aware and native sheet follows theme", () => {
    const c = read("src/components/ui/premium-select.tsx");
    expect(c).toContain("dark:text-white");
    expect(c).toContain("dark:[color-scheme:dark]");
    expect(c).toContain("min-w-0");
    expect(c).toContain("pointer-events-none");
  });
});
