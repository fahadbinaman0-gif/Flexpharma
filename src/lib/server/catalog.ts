import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { normalizeSearchText } from "@/lib/search";
import { PRIMARY_MEDICINES } from "@/lib/primary-medicines";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
} from "@/lib/server/fetch-all-pages";
import type {
  MedicineCatalogRow,
  MedicineRow,
} from "@/lib/supabase/database.types";

/**
 * Medicine catalog reads (Phase 15) — server only.
 *
 * The catalog is global reference data (BDMedData / DGDA registry,
 * CC BY 4.0) with no organization_id. Any signed-in member of a
 * pharmacy may search it; RLS (select for authenticated) enforces
 * the same in the database. It is never edited through the app —
 * pharmacies copy a row into their own medicines table instead.
 */

const CATALOG_LIMIT = 25;

/** Strip the characters that would break the PostgREST .or() filter. */
export function sanitizeCatalogTerm(term: string): string {
  return term.trim().replace(/[,%().]/g, "");
}

export async function searchCatalog(
  search?: string,
  system?: string,
): Promise<MedicineCatalogRow[]> {
  await requireMembership();
  const term = sanitizeCatalogTerm(search ?? "");
  if (term === "") return [];
  const validSystem =
    system === "allopathic" ||
    system === "ayurvedic" ||
    system === "herbal" ||
    system === "homeopathic_biochemic" ||
    system === "unani"
      ? system
      : null;
  const supabase = await createClient();
  // Smart search (migration 0028): the RPC splits the typed text into
  // words and requires every word somewhere across brand / generic /
  // strength / dosage form / manufacturer, ignoring case, spaces and
  // punctuation — so "napa 500" and "paracetamol 500mg" both match.
  const { data, error } = await supabase.rpc("search_catalog_smart", {
    p_term: term,
    p_system: validSystem,
    p_limit: CATALOG_LIMIT,
  });
  if (error || !data) return [];
  return data as MedicineCatalogRow[];
}

/**
 * Primary medicines (2026-12-06): the 40 curated catalog rows for
 * the POS quick-add list, in list order. One query by brand name,
 * then the first row per entry whose brand + generic + strength +
 * form match (a brand can have several rows — different makers or
 * packings). Comparison is normalised (case, spaces, punctuation
 * ignored), so the stored spacing of a brand name never matters.
 * Entries that do not resolve are skipped, so a catalog change can
 * only shrink the list, never break the page.
 */
export async function listPrimaryMedicines(): Promise<
  MedicineCatalogRow[]
> {
  await requireMembership();
  const supabase = await createClient();
  const brands = [...new Set(PRIMARY_MEDICINES.map((m) => m.brand_name))];
  // Chunked .in() + paging (Area C4): a common brand has many
  // catalog rows; the first 1000 must not hide the curated row.
  let rows: MedicineCatalogRow[];
  try {
    rows = await fetchAllPagesInChunks<MedicineCatalogRow, string>(
      brands,
      (chunk, from, to) =>
        supabase
          .from("medicine_catalog")
          .select("*")
          .in("brand_name", chunk)
          .order("id", { ascending: true })
          .range(from, to) as PromiseLike<{
          data: MedicineCatalogRow[] | null;
          error: { message?: string; code?: string } | null;
        }>,
      20,
    );
  } catch {
    return [];
  }
  const found: MedicineCatalogRow[] = [];
  for (const key of PRIMARY_MEDICINES) {
    const row = rows.find(
      (entry) =>
        normalizeSearchText(entry.brand_name) ===
          normalizeSearchText(key.brand_name) &&
        normalizeSearchText(entry.generic_name) ===
          normalizeSearchText(key.generic_name) &&
        normalizeSearchText(entry.strength) ===
          normalizeSearchText(key.strength) &&
        normalizeSearchText(entry.dosage_form) ===
          normalizeSearchText(key.dosage_form),
    );
    if (row) found.push(row);
  }
  return found;
}

/**
 * Generics a typed brand maps to (POS same-medicine alternatives):
 * the distinct generics of the top catalog matches of the term, at
 * most 3. "napa" -> ["Paracetamol"]; "ace" ->
 * ["Aceclofenac + Paracetamol"]. Empty for a blank term or no
 * catalog match — then the counter simply shows "no match".
 */
export async function findGenericsForTerm(term: string): Promise<string[]> {
  const results = await searchCatalog(term);
  const generics: string[] = [];
  for (const row of results.slice(0, 5)) {
    const generic = (row.generic_name ?? "").trim();
    if (generic !== "" && !generics.includes(generic)) generics.push(generic);
    if (generics.length >= 3) break;
  }
  return generics;
}

/** How many medicines per system — for the catalog stats strip. */
export async function getCatalogStats(): Promise<
  Record<string, number>
> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("catalog_stats");
  if (error || !data) return {};
  const stats: Record<string, number> = {};
  for (const row of data) {
    stats[row.system] = row.medicine_count;
  }
  return stats;
}

/**
 * Last known catalog size (Dec 2026), used ONLY when the database
 * cannot be reached — the landing page must never render broken.
 * The live count comes from public_catalog_count() (migration 0031).
 */
const CATALOG_COUNT_FALLBACK = 51_695;

/**
 * Total medicines in the global catalog, for the PUBLIC landing page.
 * Unlike getCatalogStats() this needs no membership: the
 * public_catalog_count RPC is granted to anon as well as
 * authenticated (migration 0031), and it returns only the global
 * total — no tenant data. On a database error it returns the
 * fallback count above instead of breaking the page.
 */
export async function getPublicCatalogCount(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_catalog_count");
  if (error || data === null || data === undefined) {
    return CATALOG_COUNT_FALLBACK;
  }
  return Number(data);
}

export async function getCatalogEntry(
  catalogId: string,
): Promise<MedicineCatalogRow | null> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicine_catalog")
    .select("*")
    .eq("id", catalogId)
    .single();
  if (error || !data) return null;
  return data as MedicineCatalogRow;
}

export type MedicineKey = Pick<
  MedicineRow,
  "brand_name" | "generic_name" | "strength" | "dosage_form" | "manufacturer"
>;

/** The fields that decide whether a catalog row is already in the pharmacy, plus its id. */
export async function listMedicineKeys(): Promise<
  Array<MedicineKey & { id: string }>
> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Paged (Area C4): every own medicine key, id order.
  return fetchAllPages<MedicineKey & { id: string }>(
    (from, to) =>
      supabase
        .from("medicines")
        .select(
          "id, brand_name, generic_name, strength, dosage_form, manufacturer",
        )
        .eq("organization_id", organization.id)
        .eq("is_active", true)
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data: Array<MedicineKey & { id: string }> | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
}

/** Pure match: same brand + generic + strength + form + maker (null counts as empty). */
export function catalogAlreadyAdded(
  entry: MedicineCatalogRow,
  keys: MedicineKey[],
): boolean {
  const norm = (value: string | null): string =>
    (value ?? "").trim().toLowerCase();
  return keys.some(
    (key) =>
      norm(key.brand_name) === norm(entry.brand_name) &&
      norm(key.generic_name) === norm(entry.generic_name) &&
      norm(key.strength) === norm(entry.strength) &&
      norm(key.dosage_form) === norm(entry.dosage_form) &&
      norm(key.manufacturer) === norm(entry.manufacturer),
  );
}

/**
 * The pharmacy's own medicine id for a catalog row, or null when the
 * row has not been added yet — the quick-add-to-stock action needs
 * the id to attach the new batch to (and must not add the same
 * medicine twice).
 */
export function findCatalogMedicineId(
  entry: MedicineCatalogRow,
  keys: Array<MedicineKey & { id: string }>,
): string | null {
  const norm = (value: string | null): string =>
    (value ?? "").trim().toLowerCase();
  const found = keys.find(
    (key) =>
      norm(key.brand_name) === norm(entry.brand_name) &&
      norm(key.generic_name) === norm(entry.generic_name) &&
      norm(key.strength) === norm(entry.strength) &&
      norm(key.dosage_form) === norm(entry.dosage_form) &&
      norm(key.manufacturer) === norm(entry.manufacturer),
  );
  return found?.id ?? null;
}
