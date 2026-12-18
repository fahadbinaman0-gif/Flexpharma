import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const options = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/settings/preferences-options.tsx",
  ),
  "utf8",
);

describe("settings preferences options", () => {
  it("language rows use the existing locale mechanism", () => {
    expect(options).toContain("LOCALES.map");
    expect(options).toContain("setLocale(item.code)");
    expect(options).toContain("router.refresh()");
  });

  it("theme rows use the existing theme store", () => {
    expect(options).toContain("THEME_PREFERENCES.map");
    expect(options).toContain("applyThemePreference(option)");
    expect(options).toContain("subscribeTheme");
  });

  it("active choice is marked for sight and screen readers", () => {
    expect(options).toContain('role="radio"');
    expect(options).toContain("aria-checked={selected}");
    expect(options).toContain("<Check");
  });
});
