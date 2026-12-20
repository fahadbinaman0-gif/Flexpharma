import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../../");

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("dark theme", () => {
  it("the CSS enables class-based dark mode and re-maps the tokens", () => {
    // Tailwind v4: dark: variants follow the `.dark` class on <html>,
    // and the .dark block re-maps the tokens so every token-based
    // surface flips automatically (user, 2026-12-04: a dark theme
    // beside the white theme).
    const css = read("src/app/globals.css");
    expect(css).toContain(
      '@custom-variant dark (&:where(.dark, .dark *));',
    );
    expect(css).toContain(".dark {");
    expect(css).toContain("--color-background: #0b1220;");
    expect(css).toContain("--color-foreground: #e8eef4;");
    expect(css).toContain("--color-brand-50: #0f2436;");
    expect(css).toContain("--color-brand-700: #6db6dd;");
    expect(css).toContain("--color-brand-800: #3d9bd1;");
  });

  it("the header menu flips the .dark class and remembers the choice", () => {
    const theme = read("src/lib/theme.ts");
    expect(theme).toContain('localStorage.setItem(THEME_STORAGE_KEY');
    expect(theme).toContain(
      'document.documentElement.classList.toggle("dark", resolved === "dark")',
    );
    expect(theme).toContain('"flexpharma-theme"');
    expect(theme).toContain("useSyncExternalStore");
    // System follows the OS live: a matchMedia change listener that
    // only acts while the preference is System.
    expect(theme).toContain('matchMedia("(prefers-color-scheme: dark)")');
    expect(theme).toContain('addEventListener("change"');
    expect(theme).toContain('currentState.preference === "system"');
    const toggle = read("src/components/layout/theme-toggle.tsx");
    expect(toggle).toContain("useSyncExternalStore");
    expect(toggle).toContain("applyThemePreference");
    expect(toggle).toContain("Moon");
    expect(toggle).toContain("Sun");
    expect(toggle).toContain("Monitor");
    expect(toggle).toContain("t.common.darkTheme");
    expect(toggle).toContain("t.common.lightTheme");
    expect(toggle).toContain("t.common.systemTheme");
    expect(toggle).toContain('role="menuitemradio"');
    expect(toggle).toContain("aria-checked={selected}");
    expect(read("src/components/layout/topbar.tsx")).toContain(
      "<ThemeToggle />",
    );
  });

  it("the root layout applies the saved theme before first paint", () => {
    // Without this the page flashes light when the user chose dark.
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('localStorage.getItem("flexpharma-theme")');
    expect(layout).toContain('classList.add("dark")');
    // System + dark OS must also be dark before first paint: the
    // pre-paint script checks matchMedia itself.
    expect(layout).toContain('t==="system"');
    expect(layout).toContain(
      'window.matchMedia("(prefers-color-scheme: dark)")',
    );
    expect(layout).toContain("dangerouslySetInnerHTML");
  });

  it("the dictionary names all three themes in English and Bengali", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain('theme: "Theme",');
    expect(dict).toContain('darkTheme: "Dark theme",');
    expect(dict).toContain('lightTheme: "Light theme",');
    expect(dict).toContain('systemTheme: "System theme",');
    expect(dict).toContain('theme: "থিম",');
    expect(dict).toContain('darkTheme: "ডার্ক থিম",');
    expect(dict).toContain('lightTheme: "লাইট থিম",');
    expect(dict).toContain('systemTheme: "সিস্টেম থিম",');
  });

  it("the light buttons keep white text in dark mode", () => {
    // The primary gradient ends at brand-800, which lightens in dark
    // mode — the two deep-blue panels that carry white text use
    // brand-950 instead, so no white text ever sits on a lightened
    // step. The secondary/outline buttons start from white, so they
    // get dark starts.
    const button = read("src/components/ui/button.tsx");
    expect(button).toContain("dark:from-brand-950");
    expect(button).toContain("dark:to-brand-100");
    expect(read("src/app/(auth)/layout.tsx")).toContain("bg-brand-950");
    // Admin shield tile: gradient brand-600 (keeps its colour in
    // dark) into brand-950 — never the lightening brand-700 step.
    expect(read("src/app/(admin)/layout.tsx")).toContain(
      "from-brand-600 to-brand-950",
    );
    expect(read("src/app/(auth)/layout.tsx")).not.toContain("bg-brand-700");
    expect(read("src/app/(admin)/layout.tsx")).not.toContain("brand-700");
  });
});
