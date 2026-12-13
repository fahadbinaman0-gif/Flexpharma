import { describe, expect, it } from "vitest";
import {
  GLOBAL_SEARCH_GROUP_LIMIT,
  allowedGlobalSearchGroups,
  flattenGlobalSearchGroups,
  globalSearchDbWord,
  globalSearchOrFilter,
  groupGlobalSearchResults,
  moveGlobalSearchSelection,
  sanitizeGlobalSearchTerm,
  searchGlobalPages,
  type GlobalSearchGroup,
  type GlobalSearchItem,
} from "@/lib/global-search";
import { dictionaries } from "@/lib/i18n/dictionary";
import type { Permission } from "@/lib/server/permissions";

const ALL_PERMISSIONS: Permission[] = [
  "pos.sell",
  "medicines.manage",
  "inventory.manage",
  "purchases.manage",
  "suppliers.manage",
  "customers.manage",
  "prescriptions.manage",
  "expenses.manage",
  "reports.view",
  "reports.viewAll",
  "staff.manage",
  "settings.manage",
  "subscription.manage",
  "cost.view",
];

function item(
  group: GlobalSearchItem["group"],
  id: string,
): GlobalSearchItem {
  return { id, group, title: id, detail: null, href: `/${id}` };
}

describe("allowedGlobalSearchGroups", () => {
  it("staff (POS only) get sales but no medicines/customers/suppliers/prescriptions", () => {
    expect(allowedGlobalSearchGroups(["pos.sell"])).toEqual(["sales"]);
  });

  it("prescriptions appear only with the prescriptions module", () => {
    const without = ALL_PERMISSIONS.filter(
      (p) => p !== "prescriptions.manage",
    );
    expect(allowedGlobalSearchGroups(without)).not.toContain("prescriptions");
    expect(allowedGlobalSearchGroups(ALL_PERMISSIONS)).toContain(
      "prescriptions",
    );
  });

  it("undefined permissions (unresolved) show every group; the server still enforces", () => {
    expect(allowedGlobalSearchGroups(undefined)).toEqual([
      "medicines",
      "customers",
      "sales",
      "suppliers",
      "prescriptions",
    ]);
  });
});

describe("searchGlobalPages", () => {
  it("empty query lists every accessible page", () => {
    const pages = searchGlobalPages("", ["pos.sell"], "en");
    expect(pages.map((p) => p.href)).toEqual([
      "/dashboard",
      "/pos",
      "/pos/shifts",
      "/sales",
    ]);
  });

  it("matches the English label in Bangla mode and shows the Bangla title", () => {
    const pages = searchGlobalPages("customers", ALL_PERMISSIONS, "bn");
    expect(pages).toHaveLength(1);
    expect(pages[0].href).toBe("/customers");
    expect(pages[0].title).toBe(dictionaries.bn.nav.customers);
  });

  it("matches the Bangla label in English mode", () => {
    const pages = searchGlobalPages(
      dictionaries.bn.nav.prescriptions,
      ALL_PERMISSIONS,
      "en",
    );
    expect(pages.map((p) => p.href)).toEqual(["/prescriptions"]);
  });

  it("never offers a page the role cannot open", () => {
    const pages = searchGlobalPages("settings", ["pos.sell"], "en");
    expect(pages).toEqual([]);
  });
});

describe("groupGlobalSearchResults", () => {
  it("orders groups, drops empties and caps each group", () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      item("medicines", `m${i}`),
    );
    const data: GlobalSearchGroup[] = [
      { id: "prescriptions", items: [item("prescriptions", "rx1")] },
      { id: "customers", items: [] },
      { id: "medicines", items: many },
    ];
    const groups = groupGlobalSearchResults(
      [item("pages", "dashboard")],
      data,
    );
    expect(groups.map((g) => g.id)).toEqual([
      "pages",
      "medicines",
      "prescriptions",
    ]);
    expect(groups[1].items).toHaveLength(GLOBAL_SEARCH_GROUP_LIMIT);
    expect(flattenGlobalSearchGroups(groups)).toHaveLength(
      1 + GLOBAL_SEARCH_GROUP_LIMIT + 1,
    );
  });
});

describe("moveGlobalSearchSelection", () => {
  it("wraps around both ends", () => {
    expect(moveGlobalSearchSelection(2, 1, 3)).toBe(0);
    expect(moveGlobalSearchSelection(0, -1, 3)).toBe(2);
    expect(moveGlobalSearchSelection(0, 1, 3)).toBe(1);
  });

  it("first press lands on first (down) or last (up)", () => {
    expect(moveGlobalSearchSelection(-1, 1, 4)).toBe(0);
    expect(moveGlobalSearchSelection(-1, -1, 4)).toBe(3);
  });

  it("nothing to highlight returns -1", () => {
    expect(moveGlobalSearchSelection(0, 1, 0)).toBe(-1);
  });
});

describe("query building", () => {
  it("sanitizes PostgREST-breaking characters", () => {
    expect(sanitizeGlobalSearchTerm("na%pa,(500)")).toBe("na pa 500");
    expect(sanitizeGlobalSearchTerm('  a"b\\c  ')).toBe("a b c");
  });

  it("picks the longest word for the database fetch", () => {
    expect(globalSearchDbWord("napa 500")).toBe("napa");
    expect(globalSearchDbWord("500 paracetamol")).toBe("paracetamol");
    expect(globalSearchDbWord("   ")).toBe("");
  });

  it("builds an ilike or-filter over the columns", () => {
    expect(globalSearchOrFilter(["name", "phone"], "rahim")).toBe(
      "name.ilike.%rahim%,phone.ilike.%rahim%",
    );
    expect(globalSearchOrFilter(["name"], "a%b")).toBe("name.ilike.%a b%");
  });
});

describe("global search dictionary", () => {
  it("has EN and BN strings for every group heading", () => {
    for (const locale of ["en", "bn"] as const) {
      const strings = dictionaries[locale].globalSearch;
      for (const key of [
        "placeholder",
        "pages",
        "medicines",
        "customers",
        "sales",
        "suppliers",
        "prescriptions",
        "noResults",
      ] as const) {
        expect(strings[key].trim().length, `${locale}.${key}`).toBeGreaterThan(
          0,
        );
      }
    }
  });
});
