"use server";

import { findGenericsForTerm } from "@/lib/server/catalog";
import { searchDirectorySuggestions } from "@/lib/server/directory";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

/**
 * Directory live suggestions: called from the directory search box
 * as the user types (debounced). Any signed-in member may search;
 * the dropdown shows the ranked top 8 and links each one to its
 * catalog detail page.
 */
export async function searchDirectorySuggestionsAction(
  term: string,
): Promise<MedicineCatalogRow[]> {
  return searchDirectorySuggestions(term);
}

/**
 * Generics for a typed term (Patient Aid video, 2026-12-08): the
 * directory search shows the generics the typed text maps to, so a
 * generic name leads to its brand list instead of a dead end.
 */
export async function searchDirectoryGenericsAction(
  term: string,
): Promise<string[]> {
  return findGenericsForTerm(term);
}
