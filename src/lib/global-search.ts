import { NAV_ITEMS } from "@/lib/navigation";
import { dictionaries, type Locale } from "@/lib/i18n/dictionary";
import { medicineMatchesQuery, normalizeSearchText } from "@/lib/search";
import type { Permission } from "@/lib/server/permissions";

/**
 * Global search / command palette (2026-12-11, from the owner's
 * PharmaTrack screenshots: "Search pages, products, receipt
 * numbers..."). Pure, client-safe helpers live here — grouping,
 * permission filtering, page matching and keyboard maths — so they
 * are unit-testable without a database. The tenant-scoped queries
 * are in src/lib/server/global-search.ts; the palette UI is
 * src/components/layout/global-search.tsx.
 *
 * Permission rule (same authority as the sidebar): a result group
 * only appears when the signed-in role may use that module — the
 * Owner's module switch decides for Manager/Staff, and the server
 * re-checks before running each group's query, so a hidden group
 * is never just hidden in the UI. Purchase cost is never part of a
 * result at all (cost.view, Feature 8): medicine rows carry stock
 * quantity only.
 */

export type GlobalSearchGroupId =
  | "pages"
  | "medicines"
  | "customers"
  | "sales"
  | "suppliers"
  | "prescriptions";

/** Display order of the groups in the palette. */
export const GLOBAL_SEARCH_GROUP_ORDER: GlobalSearchGroupId[] = [
  "pages",
  "medicines",
  "customers",
  "sales",
  "suppliers",
  "prescriptions",
];

/**
 * Permission that unlocks each data group (Pages are filtered per
 * nav item instead). Medicines follow the Medicines module because
 * a result opens /medicines/[id], which that module gates; Sales
 * follow POS, like the Sales nav item.
 */
export const GLOBAL_SEARCH_GROUP_PERMISSIONS: Record<
  Exclude<GlobalSearchGroupId, "pages">,
  Permission
> = {
  medicines: "medicines.manage",
  customers: "customers.manage",
  sales: "pos.sell",
  suppliers: "suppliers.manage",
  prescriptions: "prescriptions.manage",
};

/** Results shown per group — the palette stays a quick jump, not a list page. */
export const GLOBAL_SEARCH_GROUP_LIMIT = 5;

/** Server search starts at this many characters (pages match from 1). */
export const GLOBAL_SEARCH_MIN_CHARS = 2;

export type GlobalSearchItem = {
  /** Stable within its group (row id, or href for pages). */
  id: string;
  group: GlobalSearchGroupId;
  title: string;
  /**
   * Language-neutral detail line composed on the server (generic +
   * strength, a phone number, a doctor's name). Localised bits —
   * stock status, sale date/total — travel in the fields below and
   * are formatted by the palette in the current language.
   */
  detail: string | null;
  href: string;
  /** Medicines only: unexpired units on hand + the low-stock line. */
  stockQty?: number;
  minStock?: number;
  /** Sales only: invoice total + when it was sold. */
  saleTotal?: number;
  saleDate?: string;
};

export type GlobalSearchGroup = {
  id: GlobalSearchGroupId;
  items: GlobalSearchItem[];
};

/**
 * Which data groups this user may search. `allowedPermissions`
 * undefined means "not resolved" (the sidebar treats it the same
 * way: everything shows) — the server still enforces the real
 * check per group, so this only shapes the UI.
 */
export function allowedGlobalSearchGroups(
  allowedPermissions: Permission[] | undefined,
): Array<Exclude<GlobalSearchGroupId, "pages">> {
  const groups = Object.keys(GLOBAL_SEARCH_GROUP_PERMISSIONS) as Array<
    Exclude<GlobalSearchGroupId, "pages">
  >;
  if (!allowedPermissions) return groups;
  return groups.filter((group) =>
    allowedPermissions.includes(GLOBAL_SEARCH_GROUP_PERMISSIONS[group]),
  );
}

/**
 * Page results: the nav items this user can open, matched against
 * BOTH language labels (typing "customers" in Bangla mode, or
 * "কাস্টমার" in English mode, still finds the page) and the route
 * name. An empty query lists every accessible page ("Go to"),
 * like the screenshot that inspired this.
 */
export function searchGlobalPages(
  query: string,
  allowedPermissions: Permission[] | undefined,
  locale: Locale,
): GlobalSearchItem[] {
  const accessible = NAV_ITEMS.filter(
    (item) =>
      !item.permission ||
      !allowedPermissions ||
      allowedPermissions.includes(item.permission),
  );
  const q = query.trim();
  const matched =
    q === ""
      ? accessible
      : accessible.filter((item) =>
          medicineMatchesQuery(
            [
              dictionaries.en.nav[item.labelKey],
              dictionaries.bn.nav[item.labelKey],
              item.href.replace("/", ""),
            ],
            q,
          ),
        );
  return matched.map((item) => ({
    id: item.href,
    group: "pages" as const,
    title: dictionaries[locale].nav[item.labelKey],
    detail: null,
    href: item.href,
  }));
}

/**
 * Merge page results (computed in the browser) with data groups
 * (from the server) into display order, dropping empty groups and
 * capping each group at the limit.
 */
export function groupGlobalSearchResults(
  pages: GlobalSearchItem[],
  dataGroups: GlobalSearchGroup[],
): GlobalSearchGroup[] {
  const byId = new Map<GlobalSearchGroupId, GlobalSearchItem[]>();
  byId.set("pages", pages);
  for (const group of dataGroups) {
    byId.set(group.id, group.items);
  }
  return GLOBAL_SEARCH_GROUP_ORDER.flatMap((id) => {
    const items = (byId.get(id) ?? []).slice(0, GLOBAL_SEARCH_GROUP_LIMIT);
    return items.length > 0 ? [{ id, items }] : [];
  });
}

/** Flat list in display order — what ↑/↓ walk through. */
export function flattenGlobalSearchGroups(
  groups: GlobalSearchGroup[],
): GlobalSearchItem[] {
  return groups.flatMap((group) => group.items);
}

/**
 * Next highlighted index for ↑/↓: wraps around both ends, and a
 * first press with nothing highlighted lands on the first (↓) or
 * last (↑) row. Returns -1 when there is nothing to highlight.
 */
export function moveGlobalSearchSelection(
  current: number,
  delta: 1 | -1,
  total: number,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta === 1 ? 0 : total - 1;
  return (current + delta + total) % total;
}

/**
 * Strip characters that would break a PostgREST ilike `or(...)`
 * filter (same approach as sanitizeCustomerTerm / listMedicines),
 * collapse whitespace, and cap the length.
 */
export function sanitizeGlobalSearchTerm(term: string): string {
  return term
    .replace(/[%(),.*:"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

/**
 * The word sent to the database for a multi-word query: the longest
 * word (usually the name, not "500"), so the fetch stays narrow and
 * the remaining words are matched in code with medicineMatchesQuery.
 */
export function globalSearchDbWord(term: string): string {
  const words = sanitizeGlobalSearchTerm(term).split(" ").filter(Boolean);
  if (words.length === 0) return "";
  return words.reduce((best, word) =>
    normalizeSearchText(word).length > normalizeSearchText(best).length
      ? word
      : best,
  );
}

/** PostgREST `or` filter: any of `columns` contains `word`. */
export function globalSearchOrFilter(columns: string[], word: string): string {
  const clean = sanitizeGlobalSearchTerm(word);
  return columns.map((column) => `${column}.ilike.%${clean}%`).join(",");
}
