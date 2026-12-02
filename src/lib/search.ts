/**
 * Smart medicine search — the way people actually type a medicine name.
 *
 * A query like "napa 500" or "paracetamol 500mg" is split into words,
 * and EVERY word must appear somewhere in the medicine (brand, generic,
 * strength, dosage form, manufacturer or barcode). Case, spaces and
 * punctuation are ignored on both sides, so "500mg" matches a stored
 * strength of "500 mg" and "Napa-Extra" matches "napa extra".
 *
 * Pure functions (no database, no React) so the Medicines page can
 * filter its already-loaded list instantly in the browser, and the
 * catalog RPC (migration 0028) mirrors the same rules in SQL.
 */

/** Lowercase + strip everything but letters and digits. */
export function normalizeSearchText(
  value: string | null | undefined,
): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, "");
}

/** Split a typed query into its words ("napa 500" -> ["napa", "500"]). */
export function tokenizeSearchQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9\u0980-\u09ff]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

/**
 * True when every word of the query appears in at least one of the
 * given fields. An empty query matches everything.
 */
export function medicineMatchesQuery(
  fields: Array<string | null | undefined>,
  query: string,
): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;
  const haystacks = fields.map(normalizeSearchText);
  return tokens.every((token) =>
    haystacks.some((haystack) => haystack.includes(token)),
  );
}

/**
 * Relevance rank for a match — lower is better (2026-12-01: typing
 * "napa" must show Napa first, not Anapain / Bonapart / Sona pata,
 * which only contain the letters "napa" inside another word):
 *   0 brand is exactly the query ("Napa")
 *   1 brand starts with the query ("Napa 500", "Napa EXTRA")
 *   2 the query is a whole word inside the brand ("X Napa 500")
 *   3 brand contains the query ("Anapain", "Bonapart")
 *   4 generic contains the query ("Sona pata" for "napa")
 *   5 anything else that matched (strength, dosage, manufacturer)
 * The catalog RPC (migration 0029) mirrors the same tiers in SQL.
 */
export function medicineSearchRank(
  brand: string | null | undefined,
  generic: string | null | undefined,
  query: string,
): number {
  const q = normalizeSearchText(query);
  if (q === "") return 0;
  const b = normalizeSearchText(brand);
  if (b === q) return 0;
  if (b.startsWith(q)) return 1;
  if ((brand ?? "").toLowerCase().includes(` ${query.trim().toLowerCase()}`))
    return 2;
  if (b.includes(q)) return 3;
  if (normalizeSearchText(generic).includes(q)) return 4;
  return 5;
}
