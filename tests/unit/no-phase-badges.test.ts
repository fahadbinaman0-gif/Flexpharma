import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Regression guard: the sidebar and top bar must not show development
 * "Phase N" labels. Those badges were a Phase 1 device — each menu was
 * marked with the phase its real feature would arrive in. Every
 * feature is real now, so the labels only confuse real users.
 * (The dictionary key phaseLabel and the NavItem.phase field stay:
 * they document which phase delivered each feature.)
 */
const sidebar = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/sidebar.tsx"),
  "utf8",
);
const topbar = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/topbar.tsx"),
  "utf8",
);

describe("No Phase labels in the sidebar or top bar", () => {
  it("sidebar shows no phase badge and no (Phase N) footer", () => {
    expect(sidebar).not.toContain("phaseLabel");
    expect(sidebar).not.toContain("item.phase");
    expect(sidebar).not.toContain("(Phase 2)");
    expect(sidebar).toContain("Flexpharma · v0.2.0");
  });

  it("top bar shows no phase badge", () => {
    expect(topbar).not.toContain("phaseLabel");
    expect(topbar).not.toContain("Phase 2");
  });
});
