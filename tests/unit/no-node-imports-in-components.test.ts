import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Regression guard for the Phase 14 detail-page outage (2026-12-01):
 * the two return forms imported `randomUUID` from `node:crypto`.
 * `node:` modules cannot run in the browser, so the forms threw
 * during hydration and every sale/purchase detail page showed
 * "This page couldn't load" — while the draft purchase page (which
 * has no return form) loaded fine. Client components must use the
 * Web Crypto API (`crypto.randomUUID()`) instead, like the POS and
 * purchase forms already do. Server-only files may use `node:`.
 */
const componentsDir = path.resolve(__dirname, "../../src/components");

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else if (full.endsWith(".tsx") || full.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("no node: imports in client components", () => {
  it("no file under src/components imports a node: module", () => {
    const bad: string[] = [];
    for (const file of filesUnder(componentsDir)) {
      const text = readFileSync(file, "utf8");
      if (/(from\s+["']node:|require\(["']node:)/.test(text)) {
        bad.push(path.relative(componentsDir, file));
      }
    }
    expect(bad).toEqual([]);
  });
});
