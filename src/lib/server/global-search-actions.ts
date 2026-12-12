"use server";

import { searchGlobal } from "@/lib/server/global-search";
import type { GlobalSearchGroup } from "@/lib/global-search";

/**
 * Global search (command palette) — called from the header search
 * box as the user types (debounced, client-cached). Any signed-in
 * member may call it; searchGlobal itself only queries the groups
 * the caller's role + the Owner's module switch allow, scoped to
 * the caller's own pharmacy.
 */
export async function searchGlobalAction(
  term: string,
): Promise<GlobalSearchGroup[]> {
  try {
    return await searchGlobal(term);
  } catch {
    // Signed out / no pharmacy / locked session: the palette shows
    // its empty state instead of crashing the shell.
    return [];
  }
}
