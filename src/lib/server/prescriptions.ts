import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { sanitizePrescriptionTerm } from "@/lib/prescriptions";
import type { PrescriptionRow } from "@/lib/supabase/database.types";

/**
 * Prescription reads (server only, migration 0045). Patient data is
 * sensitive, so every read requires the prescriptions module to be
 * switched on for the caller's role (requirePermission consults the
 * Owner's toggle) and is scoped to the caller's own organization —
 * the browser never supplies an organization_id. RLS enforces the
 * same rule in the database (can_access_prescriptions).
 *
 * The migration may not be applied yet where this code runs (the
 * preview ships before the parent applies 0045). A missing table
 * must NOT crash the page: readers return `available: false` and
 * the pages show a clear "not set up yet" state, like the shift
 * panel did before migration 0042.
 */

const LIST_LIMIT = 200;

/** PostgREST code for "relation does not exist". */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01";
}

export type PrescriptionList = {
  /** False when the prescriptions table does not exist yet. */
  available: boolean;
  rows: PrescriptionRow[];
};

/** Newest first; optional search by patient name or phone. */
export async function listPrescriptions(
  search?: string,
): Promise<PrescriptionList> {
  const ctx = await requirePermission("prescriptions.manage");
  const supabase = await createClient();
  let query = supabase
    .from("prescriptions")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  const clean = search ? sanitizePrescriptionTerm(search) : "";
  if (clean) {
    query = query.or(
      `patient_name.ilike.%${clean}%,patient_phone.ilike.%${clean}%`,
    );
  }
  const { data, error } = await query;
  if (error) {
    if (isMissingTable(error)) return { available: false, rows: [] };
    return { available: true, rows: [] };
  }
  return { available: true, rows: (data as PrescriptionRow[] | null) ?? [] };
}

export type PrescriptionDetail = {
  available: boolean;
  row: PrescriptionRow | null;
};

export async function getPrescription(
  prescriptionId: string,
): Promise<PrescriptionDetail> {
  const ctx = await requirePermission("prescriptions.manage");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prescriptions")
    .select("*")
    .eq("id", prescriptionId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (error) {
    if (isMissingTable(error)) return { available: false, row: null };
    return { available: true, row: null };
  }
  return { available: true, row: data as PrescriptionRow };
}

/**
 * Short-lived signed URL for a prescription photo. The bucket is
 * private; this is the only way a photo is ever shown, and it runs
 * only after the module permission check above. Storage RLS checks
 * the same rule again for the object itself.
 */
export async function getPrescriptionPhotoUrl(
  photoPath: string | null,
): Promise<string | null> {
  if (!photoPath) return null;
  await requirePermission("prescriptions.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("prescriptions")
    .createSignedUrl(photoPath, 60 * 60);
  if (error || !data) return null;
  return data.signedUrl;
}
