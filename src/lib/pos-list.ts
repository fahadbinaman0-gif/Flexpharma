/**
 * POS medicine list folding (owner, 2026-12-12): with no search
 * term the counter list shows only the 3 most recently sold
 * medicines; the rest stay hidden behind "Show more" (+5 a tap),
 * and once everything is shown a "Show less" folds it back to 3.
 * Typed search keeps its own first page (5) with the same
 * Show more / Show less folding. Pure helpers, so the recent-3
 * selection and the expand/collapse rules are unit-testable
 * without a database or a browser.
 */

/** Rows shown before "Show more" on the default (no-search) list. */
export const POS_RECENT_COUNT = 3;
/** Rows shown before "Show more" on a typed search. */
export const POS_SEARCH_COUNT = 5;
/** Rows each "Show more" tap reveals on the stocked list. */
export const POS_PAGE_SIZE = 5;

/**
 * Medicine ids from recent sale items, newest sale first,
 * deduplicated. Rows arrive in any order; a line whose units all
 * came back (fully returned) does not count as a recent sale.
 */
export function recentSoldMedicineIds(
  rows: {
    medicine_id: string;
    quantity: number;
    quantity_returned: number;
    created_at: string;
  }[],
): string[] {
  const newestFirst = [...rows].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const ids: string[] = [];
  for (const row of newestFirst) {
    if (Number(row.quantity) - Number(row.quantity_returned ?? 0) <= 0) {
      continue;
    }
    if (!ids.includes(row.medicine_id)) ids.push(row.medicine_id);
  }
  return ids;
}

/**
 * Default POS list order: recently sold medicines first (newest
 * sale first), then the rest in their existing order. A recently
 * sold medicine with no sellable stock is simply absent here (it
 * shows as a "0 in stock" row after the stocked rows, as before),
 * and a pharmacy with fewer than 3 recent sales fills the first
 * rows from the existing order — the list is never empty just
 * because nothing has sold yet.
 */
export function orderPosDefaultList<T extends { medicine: { id: string } }>(
  sellable: T[],
  recentMedicineIds: string[],
): T[] {
  const byId = new Map(sellable.map((entry) => [entry.medicine.id, entry]));
  const recent: T[] = [];
  for (const id of recentMedicineIds) {
    const entry = byId.get(id);
    if (entry) {
      recent.push(entry);
      byId.delete(id);
    }
  }
  const rest = sellable.filter((entry) => byId.has(entry.medicine.id));
  return [...recent, ...rest];
}

/**
 * Which folding buttons a list shows: "Show more (n)" while rows
 * remain hidden (n = rows the next tap reveals), and "Show less"
 * only once the list is fully expanded past its first page — the
 * owner's rule: "sesh hole show less option ashbe" (when the end
 * is reached, Show less appears). Collapsing returns to the
 * first page (`initial` rows).
 */
export function posListControls(
  visible: number,
  total: number,
  initial: number,
  pageSize: number = POS_PAGE_SIZE,
): { showMoreCount: number | null; showLess: boolean } {
  const remaining = total - visible;
  return {
    showMoreCount: remaining > 0 ? Math.min(pageSize, remaining) : null,
    showLess: remaining <= 0 && total > initial,
  };
}
