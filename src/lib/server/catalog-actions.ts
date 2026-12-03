"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { checkMedicineLimit } from "@/lib/server/plan-limits";
import {
  catalogAlreadyAdded,
  getCatalogEntry,
  listMedicineKeys,
  searchCatalog,
} from "@/lib/server/catalog";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Catalog actions (Phase 15) — "medicines.manage", which the Owner's
 * module switch can grant to Staff: a Staff member whose Owner
 * switched Medicines ON can add, one whose switch is OFF cannot.
 *
 * Copying a catalog row into the pharmacy's own medicines table:
 * the row stays the pharmacy's own record (its own prices come
 * later, per batch). The plan medicine limit applies, exactly as
 * for a manually added medicine. A row that is already in the
 * pharmacy is refused, so the same catalog entry cannot be added
 * twice.
 */
export async function addCatalogMedicineAction(
  catalogId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        "Supabase is not configured. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    };
  }
  const ctx = await requirePermission("medicines.manage");
  await requireUsableSubscription();
  const entry = await getCatalogEntry(catalogId);
  if (!entry) {
    return { ok: false, error: "That catalog medicine was not found." };
  }
  const limitError = await checkMedicineLimit();
  if (limitError) {
    return { ok: false, error: limitError };
  }
  const keys = await listMedicineKeys();
  if (catalogAlreadyAdded(entry, keys)) {
    return {
      ok: false,
      error: "This medicine is already in your pharmacy.",
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicines")
    .insert({
      organization_id: ctx.organization.id,
      brand_name: entry.brand_name,
      generic_name: entry.generic_name,
      strength: entry.strength,
      dosage_form: entry.dosage_form,
      manufacturer: entry.manufacturer,
      data_source: "catalog",
      last_verified_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) {
    return { ok: false, error: "Could not add this medicine." };
  }
  revalidatePath("/medicines");
  redirectWithToast(`/medicines/${data.id}`);
}

/**
 * Thin void wrapper for the row button in the server-rendered
 * catalog page: a <form action={...}> prop must be a direct Server
 * Action reference returning void (or a .bind() of one). Inline
 * wrappers are NOT recognised as Server Actions and the whole page
 * 500s at request time.
 */
export async function addCatalogMedicineFormAction(
  catalogId: string,
): Promise<void> {
  await addCatalogMedicineAction(catalogId);
}

/**
 * Live catalog search (2026-12-01): called from the search box as the
 * user types (debounced). Any signed-in member may search; the
 * `added` flag marks rows already copied into this pharmacy, so the
 * list can show the "Added" badge instead of the Add button.
 */
export async function searchCatalogAction(
  term: string,
  system?: string,
): Promise<Array<MedicineCatalogRow & { added: boolean }>> {
  const results = await searchCatalog(term, system);
  if (results.length === 0) return [];
  const keys = await listMedicineKeys();
  return results.map((entry) => ({
    ...entry,
    added: catalogAlreadyAdded(entry, keys),
  }));
}
