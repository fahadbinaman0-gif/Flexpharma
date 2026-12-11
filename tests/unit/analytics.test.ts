import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, `../../${rel}`), "utf8");

/**
 * Static guard — Vercel Web Analytics (user, 2026-12-10): the
 * root layout carries the Analytics component so every page view
 * is counted, production only. The numbers show in the Vercel
 * dashboard (flexpharma → Analytics), not in the app itself.
 */
describe("Vercel Web Analytics", () => {
  it("the root layout renders Analytics in production only", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain(
      'import { Analytics } from "@vercel/analytics/next"',
    );
    expect(layout).toContain("<Analytics />");
    // Previews and local dev must not burn the free event budget.
    expect(layout).toContain(
      'process.env.VERCEL_ENV === "production"',
    );
  });

  it("the package is installed", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies?.["@vercel/analytics"]).toBeDefined();
  });
});
