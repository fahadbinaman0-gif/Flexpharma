import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Circle back app-wide + instant back + clean save bar v3
 * (owner, 2026-12-31). The labelled pill is gone everywhere;
 * back uses browser history when the previous in-app page is
 * the target; the save bar stays clean elegant (glassy was
 * rejected 2026-12-29), never a gradient surface.
 */
const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("Back circle + instant back + save bar v3", () => {
  it("back button is circle-only, no pill variant anywhere", () => {
    const back = read("src/components/layout/back-link.tsx");
    expect(back).toContain("rounded-full");
    expect(back).toContain("size-12");
    expect(back).toContain("aria-label={label}");
    expect(back).not.toContain("variant");
    expect(back).not.toContain("rounded-[18px]");
    const settings = read("src/components/settings/back-to-settings-link.tsx");
    expect(settings).not.toContain("variant");
  });

  it("back is instant via history when previous page is the target", () => {
    const back = read("src/components/layout/back-link.tsx");
    expect(back).toContain("canGoBackTo(href)");
    expect(back).toContain("router.back()");
    expect(back).toContain("prefetch={true}");
    expect(back).toContain("setSpinning(true)");
    const tracker = read("src/components/layout/nav-history.tsx");
    expect(tracker).toContain("flexpharma-nav-stack");
    expect(tracker).toContain("stack[stack.length - 2] === target");
    expect(read("src/app/layout.tsx")).toContain("<NavHistoryTracker />");
  });

  it("save bar is clean elegant v3, not glassy", () => {
    const bar = read("src/components/ui/sticky-save-bar.ts");
    expect(bar).toContain("rounded-[22px]");
    expect(bar).toContain("bg-white");
    expect(bar).toContain("dark:bg-slate-900");
    expect(bar).toContain("saveBarButtonClass");
    expect(bar).not.toContain("bg-gradient");
    expect(bar).not.toContain("backdrop-blur");
    const section = read("src/components/settings/settings-section.tsx");
    expect(section).toContain("saveBarButtonClass");
    expect(section).toContain("bg-emerald-50");
    expect(section).toContain("bg-red-50");
  });
});
