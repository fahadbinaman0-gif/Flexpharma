import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Search cache wiring (2026-12-08): all three search boxes — the
 * Directory search, the POS catalog lookup and the catalog live
 * search — answer a repeated query from the client cache instead
 * of another server round trip.
 */
const files = {
  directory: readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/directory/directory-search.tsx",
    ),
    "utf8",
  ),
  pos: readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/sales/pos-screen.tsx",
    ),
    "utf8",
  ),
  catalog: readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/medicines/catalog-live-search.tsx",
    ),
    "utf8",
  ),
};

describe("Search cache wiring", () => {
  it("every search box reads and writes the cache", () => {
    for (const [name, source] of Object.entries(files)) {
      expect(source, name).toContain("@/lib/search-cache");
      expect(source, name).toContain("getCachedSearch");
      expect(source, name).toContain("setCachedSearch");
      expect(source, name).toContain("searchCacheKey");
    }
  });

  it("each box caches under its own scope", () => {
    expect(files.directory).toContain('searchCacheKey("directory"');
    expect(files.pos).toContain('searchCacheKey("pos-stock"');
    expect(files.catalog).toContain('searchCacheKey("catalog"');
  });
});
