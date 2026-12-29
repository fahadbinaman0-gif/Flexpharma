/**
 * PostgREST paging (Area C4, 2026-12-28).
 *
 * PostgREST caps every response at 1000 rows. An unbounded select
 * therefore truncates silently — batches, medicines, customers and
 * totals quietly lose their tail, and money computed from them is
 * wrong with no error anywhere. `fetchAllPages` walks `.range()`
 * windows until a short page arrives, so callers get every row.
 *
 * Two rules every caller must keep:
 * - Stable order with an `id` tiebreak: `.order(<primary>).order("id")`.
 *   Without a total order, rows can repeat or vanish between pages
 *   when the primary key ties (same expiry, same name, same second).
 * - Errors propagate. A failed page throws instead of returning a
 *   partial list that looks complete. Callers that have a real
 *   fallback (missing table before a migration, removed_at before
 *   0053) catch the specific error code themselves.
 */

export const PAGE_SIZE = 1000;

/** `.in()` lists ride in the URL — keep each chunk modest. */
export const IN_CHUNK_SIZE = 200;

export type PageResult<T> = {
  data: T[] | null;
  error: { message?: string; code?: string } | null;
};

/**
 * Fetch every row through `fetchPage(from, to)` (inclusive range,
 * the PostgREST `.range()` shape). Throws the page error unchanged
 * (message + code preserved) so callers can branch on `error.code`.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const size = Math.max(1, Math.floor(pageSize) || PAGE_SIZE);
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await fetchPage(from, from + size - 1);
    if (error) {
      const thrown = new Error(
        error.message ?? "Could not load all rows.",
      ) as Error & { code?: string };
      if (error.code) thrown.code = error.code;
      throw thrown;
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < size) return rows;
    from += size;
  }
}

/** Split a list for chunked `.in()` queries. */
export function chunkArray<T>(items: T[], size: number = IN_CHUNK_SIZE): T[][] {
  const step = Math.max(1, Math.floor(size) || IN_CHUNK_SIZE);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += step) {
    out.push(items.slice(i, i + step));
  }
  return out;
}

/**
 * Run a paged query once per `.in()` chunk and concatenate. Each
 * chunk pages independently, so a chunk with more than PAGE_SIZE
 * matching rows still returns them all.
 */
export async function fetchAllPagesInChunks<T, K>(
  keys: K[],
  fetchChunkPage: (
    chunk: K[],
    from: number,
    to: number,
  ) => PromiseLike<PageResult<T>>,
  chunkSize: number = IN_CHUNK_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (const chunk of chunkArray(keys, chunkSize)) {
    rows.push(
      ...(await fetchAllPages<T>((from, to) => fetchChunkPage(chunk, from, to))),
    );
  }
  return rows;
}

/**
 * Loose table builder for sources whose typed shape is owned by
 * another agent / a pending migration (masked views). Only the
 * chain methods the paged readers use; results are cast by the
 * caller to their row type.
 */
export type LooseTableBuilder = {
  select: (columns: string) => LooseTableBuilder;
  eq: (column: string, value: unknown) => LooseTableBuilder;
  is: (column: string, value: unknown) => LooseTableBuilder;
  in: (column: string, values: unknown[]) => LooseTableBuilder;
  order: (
    column: string,
    options?: { ascending?: boolean },
  ) => LooseTableBuilder;
  range: (
    from: number,
    to: number,
  ) => PromiseLike<PageResult<Record<string, unknown>>>;
  single: () => PromiseLike<{
    data: Record<string, unknown> | null;
    error: { message?: string; code?: string } | null;
  }>;
};

export function looseTable(
  supabase: unknown,
  source: string,
): LooseTableBuilder {
  return (
    supabase as { from: (table: string) => LooseTableBuilder }
  ).from(source);
}
