import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS } from "@/lib/navigation";
import { dictionaries } from "@/lib/i18n/dictionary";

/**
 * Sidebar sections (owner, 2026-12-16): the menu is separated
 * under Sell / Stock / Patients / Manage headings, Dashboard on
 * top with no heading. Every item keeps its route and permission;
 * a heading renders only when the role can see an item in it, and
 * the collapsed icon rail shows a divider instead of the word.
 */

describe("sidebar nav groups", () => {
  it("groups every item except the Dashboard, in section order", () => {
    expect(NAV_GROUPS).toEqual(["sell", "stock", "patients", "manage"]);
    const ungrouped = NAV_ITEMS.filter((item) => !item.group);
    expect(ungrouped.map((item) => item.href)).toEqual(["/dashboard"]);
    const groupOrder = NAV_ITEMS.filter((item) => item.group).map(
      (item) => NAV_GROUPS.indexOf(item.group!),
    );
    expect(groupOrder).toEqual([...groupOrder].sort((a, b) => a - b));
  });

  it("puts each item in its section", () => {
    const byGroup = (group: string) =>
      NAV_ITEMS.filter((item) => item.group === group).map(
        (item) => item.href,
      );
    expect(byGroup("sell")).toEqual(["/pos", "/pos/shifts", "/sales", "/debtors"]);
    expect(byGroup("stock")).toEqual([
      "/medicines",
      "/directory",
      "/inventory",
      "/stock-takes",
      "/purchases",
      "/suppliers",
    ]);
    expect(byGroup("patients")).toEqual([
      "/customers",
      "/prescriptions",
      "/appointments",
    ]);
    expect(byGroup("manage")).toEqual([
      "/expenses",
      "/reports",
      "/branches",
      "/staff",
      "/settings",
    ]);
  });

  it("has heading words in both languages", () => {
    for (const group of NAV_GROUPS) {
      expect(dictionaries.en.navGroups[group]).toBeTruthy();
      expect(dictionaries.bn.navGroups[group]).toBeTruthy();
    }
  });

  it("hides empty sections and uses a divider in the icon rail", () => {
    const sidebar = readFileSync("src/components/layout/sidebar.tsx", "utf8");
    expect(sidebar).toContain("if (items.length === 0) return null");
    expect(sidebar).toContain('role="separator"');
    expect(sidebar).toContain("t.navGroups[group]");
  });
});
