import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Regression test for the 2026-11-29 post-login 404.
 *
 * The onboarding page lives in the `(onboarding)` route GROUP, and a
 * route group never appears in the URL: the page's real address is
 * `/create-pharmacy`, NOT `/onboarding/create-pharmacy`. Every
 * redirect to the wrong path sent a freshly logged-in user (with no
 * pharmacy yet) straight to a 404 — and the bug survived since Phase 2
 * because the onboarding page had never been opened by a real signed-in
 * user (Phase 2's live test created the pharmacy through the RPC).
 *
 * This test scans the app source for the wrong path used as a URL, so
 * the mistake cannot come back silently.
 */
function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue;
      collectFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("onboarding URL", () => {
  it("never redirects to /onboarding/create-pharmacy (the real URL is /create-pharmacy)", () => {
    const srcDir = path.resolve(__dirname, "../../src");
    const bad: string[] = [];
    for (const file of collectFiles(srcDir)) {
      const text = readFileSync(file, "utf8");
      // The component import path (@/components/onboarding/...) is fine;
      // only the URL string is wrong.
      for (const line of text.split("\n")) {
        if (line.includes('"/onboarding/create-pharmacy"')) {
          bad.push(`${path.relative(srcDir, file)}: ${line.trim()}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("the onboarding page file exists at the route-group path", () => {
    const page = path.resolve(
      __dirname,
      "../../src/app/(onboarding)/create-pharmacy/page.tsx",
    );
    expect(() => readFileSync(page, "utf8")).not.toThrow();
  });
});
