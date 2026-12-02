import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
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

/** The four fields that decide whether a catalog row is already in the pharmacy. */
export async function listMedicineKeys(): Promise<MedicineKey[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicines")
    .select("brand_name, generic_name, strength, dosage_form, manufacturer")
    .eq("organization_id", organization.id)
    .eq("is_active", true);
  if (error || !data) return [];
  return data as MedicineKey[];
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
