import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Sidebar scroll + header full screen (user, 2026-12-04): on a short
 * laptop screen the sidebar list is taller than the viewport, so the
 * bottom items could never be reached; and the header gains a
 * full-screen button that auto-collapses the sidebar while it is on.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

describe("sidebar scroll and full screen", () => {
  it("the sidebar nav scrolls inside its own container", () => {
    const sidebar = read("src/components/layout/sidebar.tsx");
    expect(sidebar).toContain("min-h-0 flex-1 overflow-y-auto");
    expect(sidebar).toContain("<NavLinks");
    // The brand stays pinned on top and the version line at the
    // bottom — only the nav list scrolls.
    expect(sidebar).toContain("Flexpharma · v0.2.0");
  });

  it("the header has a full-screen button with both states", () => {
    const button = read("src/components/layout/fullscreen-button.tsx");
    expect(button).toContain("Maximize");
    expect(button).toContain("Minimize");
    expect(button).toContain("t.common.fullscreen");
    expect(button).toContain("t.common.exitFullscreen");
    expect(button).toContain("aria-pressed={isFullscreen}");
    const topbar = read("src/components/layout/topbar.tsx");
    expect(topbar).toContain("<FullscreenButton");
    expect(topbar).toContain("onFullscreenToggle");
  });

  it("the sidebar collapses to an icon rail with a bottom toggle", () => {
    const sidebar = read("src/components/layout/sidebar.tsx");
    expect(sidebar).toContain("PanelLeftOpen");
    expect(sidebar).toContain("PanelLeftClose");
    expect(sidebar).toContain("onToggleCollapse");
    expect(sidebar).toContain("t.common.collapseSidebar");
    expect(sidebar).toContain("t.common.expandSidebar");
    // Collapsed: icons only, the label lives in the tooltip.
    expect(sidebar).toContain("title={collapsed ? t.nav[item.labelKey]");
    expect(sidebar).toContain("collapsed && \"justify-center px-0\"");
  });

  it("full screen auto-collapses the sidebar instead of hiding it", () => {
    const shell = read("src/components/layout/app-shell.tsx");
    // Esc exits full screen too, so the state follows the browser.
    expect(shell).toContain('addEventListener("fullscreenchange"');
    expect(shell).toContain("document.fullscreenElement");
    expect(shell).toContain("requestFullscreen()");
    expect(shell).toContain("exitFullscreen()");
    // Full screen on → rail; off → full menu back (in the listener,
    // so Esc works too — not a setState-in-effect).
    expect(shell).toContain("setCollapsed(full)");
    expect(shell).toContain('collapsed ? "w-[72px]" : "w-72"');
    expect(shell).toContain("onToggleCollapse={() => setCollapsed");
    // The sidebar must never vanish: no conditional lg:block.
    expect(shell).not.toContain('!isFullscreen && "lg:block"');
  });

  it("the dictionary has the full-screen and collapse labels in both languages", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain('fullscreen: "Full screen"');
    expect(dictionary).toContain('exitFullscreen: "Exit full screen"');
    expect(dictionary).toContain('fullscreen: "ফুল স্ক্রিন"');
    expect(dictionary).toContain('exitFullscreen: "ফুল স্ক্রিন বন্ধ করুন"');
    expect(dictionary).toContain('collapseSidebar: "Collapse sidebar"');
    expect(dictionary).toContain('expandSidebar: "Expand sidebar"');
    expect(dictionary).toContain('collapseSidebar: "সাইডবার ছোট করুন"');
    expect(dictionary).toContain('expandSidebar: "সাইডবার বড় করুন"');
  });
});
