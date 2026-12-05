import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { sanitizeCatalogTerm } from "@/lib/server/catalog";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

/**
 * Medicine Directory reads (migration 0035) — server only.
 *
 * The directory is a MedEx-style browse layer over the same global
 * DGDA catalog the catalog page searches: distinct brands, generics,
 * manufacturers and dosage forms with their counts, A–Z letters and
 * filters, plus the detail lists (one company's brands, one generic's
 * brands, one brand's variants). All reads go through the
 * directory_* RPCs — PostgREST has no GROUP BY — and every function
 * here requires a pharmacy membership first, exactly like the
 * catalog reads. The catalog itself is never edited through the app.
 */

export const DIRECTORY_PAGE_SIZE = 25;

/**
 * Route params arrive still percent-encoded for names with spaces: a
 * brand such as "N Cal-D" reaches the page as "N%20Cal-D", which
 * matches no catalog row, so the detail page 404s while a one-word
 * name (Napa) works. Decode once; a malformed "%" falls back to the
 * raw value so a literal "%" in a name never crashes the page.
 */
export function decodeDirectoryParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** A–Z plus "#" (starts with a digit or other non-letter), else null. */
export function normalizeDirectoryLetter(
  value: string | undefined,
): string | null {
  if (!value) return null;
  const letter = value.trim().toUpperCase();
  if (letter === "#") return "#";
  return /^[A-Z]$/.test(letter) ? letter : null;
}

export function directoryPage(value: string | undefined): number {
  const page = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

export type DirectoryCounts = {
  brands: number;
  generics: number;
  manufacturers: number;
  forms: number;
};

export async function getDirectoryCounts(): Promise<DirectoryCounts> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_counts");
  if (error || !data || data.length === 0) {
    return { brands: 0, generics: 0, manufacturers: 0, forms: 0 };
  }
  return data[0] as DirectoryCounts;
}

export type DirectoryBrandRow = {
  brand_name: string;
  generic_name: string | null;
  system: string;
  variants: number;
  total_count: number;
};

export async function listDirectoryBrands(options: {
  letter?: string | null;
  q?: string;
  system?: string | null;
  manufacturer?: string | null;
  form?: string | null;
  page?: number;
}): Promise<{ rows: DirectoryBrandRow[]; total: number }> {
  await requireMembership();
  const page = Math.max(1, options.page ?? 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_brands", {
    p_letter: options.letter ?? null,
    p_q: sanitizeCatalogTerm(options.q ?? "") || null,
    p_system: options.system ?? null,
    p_manufacturer: options.manufacturer ?? null,
    p_form: options.form ?? null,
    p_limit: DIRECTORY_PAGE_SIZE,
    p_offset: (page - 1) * DIRECTORY_PAGE_SIZE,
  });
  if (error || !data) return { rows: [], total: 0 };
  const rows = data as DirectoryBrandRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export type DirectoryGenericRow = {
  generic_name: string;
  brands: number;
  total_count: number;
};

export async function listDirectoryGenerics(options: {
  letter?: string | null;
  q?: string;
  page?: number;
}): Promise<{ rows: DirectoryGenericRow[]; total: number }> {
  await requireMembership();
  const page = Math.max(1, options.page ?? 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_generics", {
    p_letter: options.letter ?? null,
    p_q: sanitizeCatalogTerm(options.q ?? "") || null,
    p_limit: DIRECTORY_PAGE_SIZE,
    p_offset: (page - 1) * DIRECTORY_PAGE_SIZE,
  });
  if (error || !data) return { rows: [], total: 0 };
  const rows = data as DirectoryGenericRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export type DirectoryCompanyRow = {
  manufacturer: string;
  brands: number;
  generics: number;
  total_count: number;
};

export async function listDirectoryCompanies(options: {
  letter?: string | null;
  q?: string;
  page?: number;
}): Promise<{ rows: DirectoryCompanyRow[]; total: number }> {
  await requireMembership();
  const page = Math.max(1, options.page ?? 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_companies", {
    p_letter: options.letter ?? null,
    p_q: sanitizeCatalogTerm(options.q ?? "") || null,
    p_limit: DIRECTORY_PAGE_SIZE,
    p_offset: (page - 1) * DIRECTORY_PAGE_SIZE,
  });
  if (error || !data) return { rows: [], total: 0 };
  const rows = data as DirectoryCompanyRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export type DirectoryFormRow = {
  dosage_form: string;
  medicines: number;
};

export async function listDirectoryForms(): Promise<DirectoryFormRow[]> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_forms");
  if (error || !data) return [];
  return data as DirectoryFormRow[];
}

export type DirectoryCompanyStats = {
  brands: number;
  generics: number;
  medicines: number;
};

export async function getDirectoryCompanyStats(
  manufacturer: string,
): Promise<DirectoryCompanyStats | null> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_company_stats", {
    p_manufacturer: manufacturer,
  });
  if (error || !data || data.length === 0) return null;
  return data[0] as DirectoryCompanyStats;
}

export type DirectoryGenericBrandRow = MedicineCatalogRow & {
  total_count: number;
};

export async function listDirectoryGenericBrands(options: {
  generic: string;
  company?: string | null;
  strength?: string | null;
  sort?: "name" | "price";
  page?: number;
}): Promise<{ rows: DirectoryGenericBrandRow[]; total: number }> {
  await requireMembership();
  const page = Math.max(1, options.page ?? 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_generic_brands", {
    p_generic: options.generic,
    p_company: options.company ?? null,
    p_strength: options.strength ?? null,
    p_sort: options.sort ?? "name",
    p_limit: DIRECTORY_PAGE_SIZE,
    p_offset: (page - 1) * DIRECTORY_PAGE_SIZE,
  });
  if (error || !data) return { rows: [], total: 0 };
  const rows = data as DirectoryGenericBrandRow[];
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export type DirectoryGenericFilters = {
  manufacturers: string[];
  strengths: string[];
};

export async function getDirectoryGenericFilters(
  generic: string,
): Promise<DirectoryGenericFilters> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_generic_filters", {
    p_generic: generic,
  });
  if (error || !data || data.length === 0) {
    return { manufacturers: [], strengths: [] };
  }
  const row = data[0] as {
    manufacturers: string[] | null;
    strengths: string[] | null;
  };
  return {
    manufacturers: row.manufacturers ?? [],
    strengths: row.strengths ?? [],
  };
}

/** Every catalog row of one brand, for the "also available as" list. */
export async function listDirectoryBrandVariants(
  brand: string,
): Promise<MedicineCatalogRow[]> {
  await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("directory_brand_variants", {
    p_brand: brand,
  });
  if (error || !data) return [];
  return data as MedicineCatalogRow[];
}

/**
 * Live suggestions for the directory search box: the same ranked
 * smart search as the catalog page (migration 0029 — exact brand
 * first, then starts-with, whole-word, contains, generic), just
 * capped at 8 rows and without the pharmacy's Added flags, which
 * the dropdown does not show.
 */
export async function searchDirectorySuggestions(
  term: string,
): Promise<MedicineCatalogRow[]> {
  await requireMembership();
  const clean = sanitizeCatalogTerm(term);
  if (clean === "") return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_catalog_smart", {
    p_term: clean,
    p_system: null,
    p_limit: 8,
  });
  if (error || !data) return [];
  return data as MedicineCatalogRow[];
}
