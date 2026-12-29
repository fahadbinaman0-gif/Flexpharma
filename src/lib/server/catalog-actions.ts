"use server";

import { revalidatePath } from "next/cache";
import {
  fail,
  mapDbError,
  planLimitMax,
} from "@/lib/server/error-mapping";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { checkMedicineLimit } from "@/lib/server/plan-limits";
import {
  catalogAlreadyAdded,
  findGenericsForTerm,
  getCatalogEntry,
  listMedicineKeys,
  listPrimaryMedicines,
  searchCatalog,
} from "@/lib/server/catalog";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";
import { defaultPackSize } from "@/lib/strip-pricing";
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
    return fail("notConfigured");
  }
  const ctx = await requirePermission("medicines.manage");
  await requireUsableSubscription();
  const entry = await getCatalogEntry(catalogId);
  if (!entry) {
    return fail("catalogMedicineNotFound");
  }
  const limitError = await checkMedicineLimit();
  if (limitError) {
    const max = planLimitMax(limitError);
    return max === undefined
      ? fail("planLimit", { upgradeLink: true })
      : fail("planLimitMedicines", { params: { max }, upgradeLink: true });
  }
  const keys = await listMedicineKeys();
  if (catalogAlreadyAdded(entry, keys)) {
    return fail("catalogMedicineAlreadyAdded");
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
      pack_size: defaultPackSize(entry.dosage_form),
      data_source: "catalog",
      last_verified_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) {
    return fail(mapDbError(error, "medicineAddFailed"));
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

/**
 * Lean catalog search for POS (2026-12-04): the same rows, without
 * the `added` flag. POS never shows it — it filters rows against
 * its own stocked list instead — so this skips the second
 * membership lookup and the medicines query that searchCatalogAction
 * pays on every keystroke, and the search answers sooner.
 */
export async function searchCatalogForStockAction(
  term: string,
): Promise<MedicineCatalogRow[]> {
  return searchCatalog(term);
}

/**
 * Primary medicines for the POS quick-add list (2026-12-06): the
 * 40 curated catalog rows, in list order. Read-only; any signed-in
 * member may call it (listPrimaryMedicines enforces membership).
 * The POS page loads it once with the rest of the screen data.
 */
export async function listPrimaryMedicinesAction(): Promise<
  MedicineCatalogRow[]
> {
  return listPrimaryMedicines();
}

/**
 * Same-medicine alternatives for POS: the generics a typed brand
 * maps to, so the counter can offer another brand with the same
 * generic when the searched brand is not in stock. Read-only; any
 * signed-in member may call it (searchCatalog enforces membership).
 * Short terms resolve to nothing — the counter never looks up a
 * single letter.
 */
export async function findSameGenericAction(term: string): Promise<string[]> {
  if (term.trim().length < 2) return [];
  return findGenericsForTerm(term);
}
