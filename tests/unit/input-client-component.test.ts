import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// Regression 2026-12-21: /expenses crashed (digest 1939082941) —
// Input creates an onChange handler, so it must be a Client
// Component; as a server component Next refuses to pass the
// handler to the DOM input when rendered from a server page
// (ReportFilterForm date inputs).
describe("Input is a client component", () => {
  it("declares use client before imports", () => {
    const s = readFileSync(join(process.cwd(), "src/components/ui/input.tsx"), "utf8");
    expect(s.trimStart().startsWith('"use client";')).toBe(true);
    expect(s).toContain("normalizeLeadingZeros");
  });
  it("no server page passes onChange to Input", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => {
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : [];
    });
    for (const file of walk(join(process.cwd(), "src/app"))) {
      const s = readFileSync(file, "utf8");
      if (s.includes('"use client"')) continue;
      for (const m of s.matchAll(/<Input\b[^>]*>/g)) {
        expect(m[0], file).not.toContain("onChange");
      }
    }
  });
});
