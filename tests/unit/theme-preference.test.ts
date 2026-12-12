import { describe, expect, it } from "vitest";
import {
  parseThemePreference,
  resolveTheme,
  THEME_PREFERENCES,
} from "@/lib/theme";

describe("theme preference resolution", () => {
  it("light and dark ignore the OS preference", () => {
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
  });

  it("system follows the OS preference both ways", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("the menu offers exactly light, dark, system", () => {
    expect(THEME_PREFERENCES).toEqual(["light", "dark", "system"]);
  });
});

describe("stored theme value parsing", () => {
  it("keeps legacy light/dark choices and the new system value", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
  });

  it("no stored choice keeps the historical light default", () => {
    // Users who never picked a theme must not be silently switched
    // to System (and a dark OS) by this feature.
    expect(parseThemePreference(null)).toBe("light");
    expect(parseThemePreference(undefined)).toBe("light");
    expect(parseThemePreference("")).toBe("light");
  });

  it("invalid or corrupted values fall back to light", () => {
    expect(parseThemePreference("Dark")).toBe("light");
    expect(parseThemePreference("auto")).toBe("light");
    expect(parseThemePreference(42)).toBe("light");
    expect(parseThemePreference({})).toBe("light");
  });
});
