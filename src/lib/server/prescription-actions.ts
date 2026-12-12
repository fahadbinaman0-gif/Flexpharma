"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { prescriptionSchema } from "@/lib/validation/prescriptions";
import {
  PRESCRIPTION_PHOTO_TYPES,
  validatePrescriptionPhoto,
} from "@/lib/prescriptions";
import { getPrescription } from "@/lib/server/prescriptions";
import { listBranches } from "@/lib/server/inventory";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { todayDhakaISO } from "@/lib/dates";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Prescription Server Actions (migration 0045).
 * Every action re-validates input, resolves the organization from
 * the authenticated membership, and requires the prescriptions
 * module to be switched on for the caller's role — the browser
 * never decides organization_id, role, or the storage path.
 *
 * The photo goes to the PRIVATE "prescriptions" bucket at
 * <organization_id>/<prescription_id>.<ext>; only its path is stored
 * on the row, and it is shown through signed URLs only. Upload runs
 * first: if it fails, no row is saved; if the row insert then
 * fails, the uploaded object is removed again.
 */

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

export async function createPrescriptionAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("prescriptions.manage");
  await requireUsableSubscription();
  const parsed = prescriptionSchema.safeParse({
    patientName: formData.get("patientName"),
    patientPhone: formData.get("patientPhone"),
    doctorName: formData.get("doctorName") ?? undefined,
    note: formData.get("note") ?? undefined,
    refillDays: formData.get("refillDays") ?? undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the form — some details are missing or invalid.",
    };
  }
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return { ok: false, error: "Add a photo of the prescription." };
  }
  const photoError = validatePrescriptionPhoto(photo);
  if (photoError === "type") {
    return { ok: false, error: "Photo must be a JPG, PNG or WebP image." };
  }
  if (photoError === "size") {
    return { ok: false, error: "Photo is too large — please take a smaller photo." };
  }

  const supabase = await createClient();
  const prescriptionId = randomUUID();
  const ext = PRESCRIPTION_PHOTO_TYPES[photo.type];
  const photoPath = `${ctx.organization.id}/${prescriptionId}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("prescriptions")
    .upload(photoPath, photo, { upsert: false, contentType: photo.type });
  if (uploadError) {
    return { ok: false, error: "Could not upload the photo. Please try again." };
  }

  const branches = await listBranches();
  const { error } = await supabase.from("prescriptions").insert({
    id: prescriptionId,
    organization_id: ctx.organization.id,
    branch_id: branches[0]?.id ?? null,
    patient_name: parsed.data.patientName,
    patient_phone: parsed.data.patientPhone,
    doctor_name: parsed.data.doctorName ?? null,
    note: parsed.data.note ?? null,
    photo_path: photoPath,
    prescription_date: todayDhakaISO(),
    refill_days: parsed.data.refillDays ?? null,
    created_by: ctx.user.id,
  });
  if (error) {
    // Never leave a patient photo behind without its record.
    await supabase.storage.from("prescriptions").remove([photoPath]);
    return { ok: false, error: "Could not save the prescription." };
  }
  revalidatePath("/prescriptions");
  redirectWithToast(`/prescriptions/${prescriptionId}`);
}

/**
 * Delete a prescription and its photo. Owner/Manager only (and the
 * module switch must be on for a Manager); RLS enforces the same.
 * No subscription guard: removing patient data must never be
 * blocked by a billing state.
 */
export async function deletePrescriptionAction(
  prescriptionId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("prescriptions.manage");
  if (ctx.membership.role === "staff") {
    return {
      ok: false,
      error: "Only the owner or a manager can delete a prescription.",
    };
  }
  const { row } = await getPrescription(prescriptionId);
  if (!row) {
    return { ok: false, error: "Prescription not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("prescriptions")
    .delete()
    .eq("id", prescriptionId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return { ok: false, error: "Could not delete the prescription." };
  }
  if (row.photo_path) {
    // Best effort: the record is gone; a leftover object stays
    // private in the bucket and unreachable without its row.
    await supabase.storage.from("prescriptions").remove([row.photo_path]);
  }
  revalidatePath("/prescriptions");
  redirectWithToast("/prescriptions");
}
