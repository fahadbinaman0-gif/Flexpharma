"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { appointmentSchema } from "@/lib/validation/appointments";
import {
  appointmentTimeProblem,
  canTransitionAppointment,
  dhakaWallTimeToISO,
  isAppointmentStatus,
  type AppointmentStatus,
} from "@/lib/appointments";
import { getAppointment } from "@/lib/server/appointments";
import { listBranches } from "@/lib/server/inventory";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Appointment Server Actions (migration 0047 Section B).
 * Every action re-validates input, resolves the organization from
 * the authenticated membership, and requires the appointments
 * module to be switched on for the caller's role — the browser
 * never decides organization_id or role.
 *
 * The form sends a Dhaka wall-clock string; it is converted to a
 * UTC instant here (src/lib/appointments.ts) and bounded to one
 * year past / two years future, so a wrong-year typo cannot book
 * an appointment nobody will ever see. There is no delete action:
 * cancelling is a status, and finished appointments stay in Past.
 */

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

type ParsedAppointment = {
  patientName: string;
  patientPhone: string | null;
  doctorName: string | null;
  note: string | null;
  appointmentAtISO: string;
};

function parseAppointmentForm(
  formData: FormData,
): ParsedAppointment | { error: string } {
  const parsed = appointmentSchema.safeParse({
    patientName: formData.get("patientName"),
    patientPhone: formData.get("patientPhone") ?? undefined,
    doctorName: formData.get("doctorName") ?? undefined,
    note: formData.get("note") ?? undefined,
    appointmentAt: formData.get("appointmentAt"),
  });
  if (!parsed.success) {
    return {
      error: "Check the form — some details are missing or invalid.",
    };
  }
  const appointmentAtISO = dhakaWallTimeToISO(parsed.data.appointmentAt);
  if (!appointmentAtISO) {
    return { error: "Choose a valid date and time." };
  }
  const problem = appointmentTimeProblem(appointmentAtISO, new Date());
  if (problem === "too-past") {
    return {
      error: "That date is more than a year ago — please check the year.",
    };
  }
  if (problem === "too-future") {
    return {
      error: "That date is more than two years ahead — please check the year.",
    };
  }
  if (problem) return { error: "Choose a valid date and time." };
  return {
    patientName: parsed.data.patientName,
    patientPhone: parsed.data.patientPhone ?? null,
    doctorName: parsed.data.doctorName ?? null,
    note: parsed.data.note ?? null,
    appointmentAtISO,
  };
}

export async function createAppointmentAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("appointments.manage");
  await requireUsableSubscription();
  const parsed = parseAppointmentForm(formData);
  if ("error" in parsed) return { ok: false, error: parsed.error };

  const branches = await listBranches();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .insert({
      organization_id: ctx.organization.id,
      branch_id: branches[0]?.id ?? null,
      patient_name: parsed.patientName,
      patient_phone: parsed.patientPhone,
      doctor_name: parsed.doctorName,
      note: parsed.note,
      appointment_at: parsed.appointmentAtISO,
      status: "scheduled",
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    return { ok: false, error: "Could not save the appointment." };
  }
  revalidatePath("/appointments");
  redirectWithToast(`/appointments/${data.id}`);
}

/** Reschedule / edit details. Status is changed separately below. */
export async function updateAppointmentAction(
  appointmentId: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("appointments.manage");
  await requireUsableSubscription();
  const parsed = parseAppointmentForm(formData);
  if ("error" in parsed) return { ok: false, error: parsed.error };
  const { row } = await getAppointment(appointmentId);
  if (!row) {
    return { ok: false, error: "Appointment not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("appointments")
    .update({
      patient_name: parsed.patientName,
      patient_phone: parsed.patientPhone,
      doctor_name: parsed.doctorName,
      note: parsed.note,
      appointment_at: parsed.appointmentAtISO,
    })
    .eq("id", appointmentId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return { ok: false, error: "Could not save the appointment." };
  }
  revalidatePath("/appointments");
  revalidatePath(`/appointments/${appointmentId}`);
  redirectWithToast(`/appointments/${appointmentId}`);
}

/**
 * Mark done / cancelled / no-show, or reopen a finished one.
 * Transitions follow canTransitionAppointment; the current status
 * is re-read server-side and the update is guarded on it, so two
 * people tapping at once cannot flip a finished appointment.
 * No subscription guard: recording what happened (or cancelling)
 * must never be blocked by a billing state.
 */
export async function setAppointmentStatusAction(
  appointmentId: string,
  status: AppointmentStatus,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("appointments.manage");
  if (!isAppointmentStatus(status)) {
    return { ok: false, error: "Unknown appointment status." };
  }
  const { row } = await getAppointment(appointmentId);
  if (!row) {
    return { ok: false, error: "Appointment not found in your pharmacy." };
  }
  if (!canTransitionAppointment(row.status, status)) {
    return {
      ok: false,
      error: "This appointment cannot change to that status.",
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", appointmentId)
    .eq("organization_id", ctx.organization.id)
    .eq("status", row.status)
    .select("id");
  if (error || !data || data.length === 0) {
    return { ok: false, error: "Could not update the appointment." };
  }
  revalidatePath("/appointments");
  revalidatePath(`/appointments/${appointmentId}`);
  return { ok: true };
}
