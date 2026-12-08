import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";

describe("search cache", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T08:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("normalizes the key: case and surrounding spaces do not matter", () => {
    expect(searchCacheKey("pos-stock", "  Napa ")).toBe(
      searchCacheKey("pos-stock", "napa"),
    );
    expect(searchCacheKey("pos-stock", "napa")).not.toBe(
      searchCacheKey("directory", "napa"),
    );
  });

  it("returns what was stored under the same key", () => {
    setCachedSearch(searchCacheKey("directory", "napa"), { rows: [1] });
    expect(
      getCachedSearch<{ rows: number[] }>(
        searchCacheKey("directory", "NAPA"),
      ),
    ).toEqual({ rows: [1] });
    expect(getCachedSearch(searchCacheKey("directory", "seclo"))).toBeUndefined();
  });

  it("expires entries after 60 seconds", () => {
    const key = searchCacheKey("catalog", "expiry-check");
    setCachedSearch(key, [1]);
    vi.setSystemTime(new Date("2026-12-08T08:00:59Z"));
    expect(getCachedSearch(key)).toEqual([1]);
    vi.setSystemTime(new Date("2026-12-08T08:01:01Z"));
    expect(getCachedSearch(key)).toBeUndefined();
  });

  it("evicts the oldest entry past 60 entries", () => {
    for (let i = 0; i < 60; i++) {
      setCachedSearch(searchCacheKey("pos-stock", `term-${i}`), i);
    }
    setCachedSearch(searchCacheKey("pos-stock", "term-60"), 60);
    expect(
      getCachedSearch(searchCacheKey("pos-stock", "term-0")),
    ).toBeUndefined();
    expect(getCachedSearch(searchCacheKey("pos-stock", "term-60"))).toBe(60);
    expect(getCachedSearch(searchCacheKey("pos-stock", "term-59"))).toBe(59);
  });
});
