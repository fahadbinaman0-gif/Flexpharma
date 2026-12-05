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
 * Same-medicine alternatives: the stocked entries whose generic is
 * one of the given generics. Comparison is normalised (case, spaces
 * and punctuation ignored), so a pharmacy's "Paracetamol" matches
 * the catalog's "Paracetamol" even if one was typed with a stray
 * space. Pure — the POS screen uses it on its already-loaded
 * stocked list, so no extra data leaves the browser.
 */
export function findSameGenericAlternatives<
  Entry extends { medicine: { generic_name: string | null } },
>(entries: Entry[], generics: string[]): Entry[] {
  if (generics.length === 0) return [];
  const wanted = new Set(
    generics.map(normalizeSearchText).filter((g) => g !== ""),
  );
  if (wanted.size === 0) return [];
  return entries.filter((entry) =>
    wanted.has(normalizeSearchText(entry.medicine.generic_name)),
  );
}

/**
 * Whether a catalog row is already sellable in this pharmacy: the
 * same brand + generic + strength + form + maker as a stocked
 * medicine (null counts as empty). POS search uses it to keep a
 * stocked medicine from appearing twice — once as a direct stocked
 * match and once as a catalog row.
 */
export function catalogRowIsStocked(
  entry: {
    brand_name: string | null;
    generic_name: string | null;
    strength: string | null;
    dosage_form: string | null;
    manufacturer: string | null;
  },
  sellable: Array<{
    medicine: {
      brand_name: string | null;
      generic_name: string | null;
      strength: string | null;
      dosage_form: string | null;
      manufacturer: string | null;
    };
  }>,
): boolean {
  const norm = (value: string | null): string =>
    normalizeSearchText(value ?? "");
  return sellable.some(
    (item) =>
      norm(item.medicine.brand_name) === norm(entry.brand_name) &&
      norm(item.medicine.generic_name) === norm(entry.generic_name) &&
      norm(item.medicine.strength) === norm(entry.strength) &&
      norm(item.medicine.dosage_form) === norm(entry.dosage_form) &&
      norm(item.medicine.manufacturer) === norm(entry.manufacturer),
  );
}

/**
 * Display name for a medicine row: the brand, plus the strength
 * only when the brand does not already carry it. The catalog often
 * bakes the strength into the brand ("Amotid 500", "Thyrox 100 mcg",
 * "J Zinc 10mg/5ml"), so a plain `brand + strength` prints it twice
 * ("Amotid 500 500 mg") — and the raw catalog brand is messy: 7,669
 * rows carry double spaces ("Amotid    250"), and the strength is
 * often spaced differently from the brand ("10mg/5ml" vs "10 mg/5 ml").
 * So the brand's spaces are collapsed first, and the comparison
 * ignores spaces and case. Three cases:
 *   - the brand ends with the whole strength ("Thyrox 100 mcg" +
 *     "100 mcg", "J Zinc 10mg/5ml" + "10 mg/5 ml") → brand alone.
 *   - the brand ends with the strength's number and the strength
 *     adds a qualifier ("Zitum 500 mg" + "500 mg/vial") → brand
 *     plus only the qualifier ("Zitum 500 mg/vial").
 *   - the brand carries only the number ("Amotid 500" + "500 mg")
 *     or only the number+unit ("Napa 500 mg" + "500") → brand
 *     alone (the established behaviour — the unit is implied).
 * Anything else ("Napa" + "500 mg", or units that differ, like
 * "Lidocaine 1%" + "1 gm/100 gm") prints both, as before.
 */
export function medicineDisplayName(
  brand: string | null,
  strength: string | null,
): string {
  const name = (brand ?? "").trim().replace(/\s+/g, " ");
  const s = (strength ?? "").trim();
  if (!s) return name;
  const flat = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  if (flat(name).endsWith(flat(s))) return name;
  // The strength is already written inside the brand ("X 500 mg
  // Tablet" + "500 mg") — showing it again duplicates it.
  if (flat(name).includes(flat(s))) return name;
  const tail = name.match(/([\d.,]+)\s*([a-zA-Z%]*)\s*$/);
  const head = s.match(/^([\d.,]+)\s*([a-zA-Z%]*)/);
  // Numbers compare by value (".5" is the same strength as "0.5"),
  // and "g" is the same unit as "gm" — the catalog mixes both.
  const numOf = (raw: string) => {
    const n = Number(raw.replace(/,/g, ""));
    return Number.isNaN(n) ? null : n;
  };
  const unitOf = (raw: string) =>
    raw.toLowerCase() === "g" ? "gm" : raw.toLowerCase();
  // A percent is the same strength written another way: N% is
  // N gm per 100 gm (or ml), and N x 10 mg per ml ("Lidocaine 1%"
  // + "1 gm/100 gm", "Contova 0.1%" + "1 mg/ml").
  const pct = name.match(/([\d.,]+)\s*%\s*$/);
  if (pct) {
    const pNum = numOf(pct[1]);
    const gm100 = s.match(/^([\d.,]+)\s*gm\s*\/\s*100\b/);
    if (gm100 && pNum !== null && numOf(gm100[1]) === pNum) return name;
    const mgml = s.match(/^([\d.,]+)\s*mg\s*\/\s*ml\b/);
    if (mgml && pNum !== null && numOf(mgml[1]) === pNum * 10)
      return name;
  }
  if (tail && head) {
    const tailNum = numOf(tail[1]);
    const headNum = numOf(head[1]);
    const sameNumber =
      tailNum !== null && headNum !== null
        ? tailNum === headNum
        : tail[1] === head[1];
    if (sameNumber) {
      // A word after the number that is a release form, a dosage
      // form or a route ("ER", "IV", "Tablet", "Capsule") is not a
      // unit — the number is bare ("Abaclor 375 ER" + "375 mg").
      const suffixes = new Set([
        "er",
        "sr",
        "tr",
        "ds",
        "iv",
        "im",
        "xl",
        "xr",
        "cr",
        "la",
        "mr",
        "od",
        "bd",
        "dt",
        "plus",
        "forte",
        "tablet",
        "capsule",
      ]);
      const tailUnit = suffixes.has(tail[2].toLowerCase())
        ? ""
        : unitOf(tail[2]);
      const headUnit = unitOf(head[2]);
      if (tailUnit === headUnit) {
        const rest = s.slice(head[0].length);
        return rest ? `${name}${rest}` : name;
      }
      if (tailUnit === "" || headUnit === "") return name;
    }
  }
  return `${name} ${s}`.trim();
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
