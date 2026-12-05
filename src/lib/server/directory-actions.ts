"use server";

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
