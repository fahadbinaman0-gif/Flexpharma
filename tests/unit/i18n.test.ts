import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionary";

function leafPaths(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "string") return [prefix];
  if (obj && typeof obj === "object") {
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
      leafPaths(v, prefix ? `${prefix}.${k}` : k),
    );
  }
  return [prefix];
}

function getPath(obj: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === "object"
          ? (acc as Record<string, unknown>)[key]
          : undefined,
      obj,
    );
}

describe("i18n dictionaries", () => {
  it("bn has exactly the same keys as en (no missing or extra labels)", () => {
    const enPaths = leafPaths(dictionaries.en).sort();
    const bnPaths = leafPaths(dictionaries.bn).sort();
    expect(bnPaths).toEqual(enPaths);
  });

  it("every label is a non-empty string", () => {
    for (const path of leafPaths(dictionaries.en)) {
      const value = getPath(dictionaries.en, path);
      expect(typeof value, path).toBe("string");
      expect((value as string).trim().length, path).toBeGreaterThan(0);
    }
  });

  it("app name and tagline are identical in both languages (brand strings)", () => {
    expect(dictionaries.bn.appName).toBe(dictionaries.en.appName);
    expect(dictionaries.bn.tagline).toBe(dictionaries.en.tagline);
  });
});
