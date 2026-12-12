import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { sanitizeAppointmentTerm } from "@/lib/appointments";
import type { AppointmentRow } from "@/lib/supabase/database.types";

/**
 * Appointment reads (server only, migration 0047 Section B).
 * Patient data is sensitive, so every read requires the
 * appointments module to be switched on for the caller's role
 * (requirePermission consults the Owner's toggle) and is scoped to
 * the caller's own organization — the browser never supplies an
 * organization_id. RLS enforces the same rule in the database
 * (can_access_appointments).
 *
 * The migration may not be applied yet where this code runs (the
 * preview ships before the parent applies 0047). A missing table
 * must NOT crash the page: readers return `available: false` and
 * the pages show a clear "not set up yet" state, like
 * prescriptions did before migration 0045.
 */

const SCHEDULED_LIMIT = 500;
const FINISHED_LIMIT = 200;

/** PostgREST code for "relation does not exist". */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01";
}

export type AppointmentList = {
  /** False when the appointments table does not exist yet. */
  available: boolean;
  rows: AppointmentRow[];
};

/**
 * Scheduled appointments soonest-first (today's work and everything
 * upcoming, including overdue ones still open) plus the most
 * recent finished ones for the Past group; optional search by
 * patient name or phone. Grouping/sorting for display lives in
 * src/lib/appointments.ts.
 */
export async function listAppointments(
  search?: string,
): Promise<AppointmentList> {
  const ctx = await requirePermission("appointments.manage");
  const supabase = await createClient();
  const clean = search ? sanitizeAppointmentTerm(search) : "";
  const base = () => {
    let query = supabase
      .from("appointments")
      .select("*")
      .eq("organization_id", ctx.organization.id);
    if (clean) {
      query = query.or(
        `patient_name.ilike.%${clean}%,patient_phone.ilike.%${clean}%`,
      );
    }
    return query;
  };
  const [scheduled, finished] = await Promise.all([
    base()
      .eq("status", "scheduled")
      .order("appointment_at", { ascending: true })
      .limit(SCHEDULED_LIMIT),
    base()
      .neq("status", "scheduled")
      .order("appointment_at", { ascending: false })
      .limit(FINISHED_LIMIT),
  ]);
  if (scheduled.error || finished.error) {
    if (isMissingTable(scheduled.error) || isMissingTable(finished.error)) {
      return { available: false, rows: [] };
    }
    return { available: true, rows: [] };
  }
  return {
    available: true,
    rows: [
      ...((scheduled.data as AppointmentRow[] | null) ?? []),
      ...((finished.data as AppointmentRow[] | null) ?? []),
    ],
  };
}

export type AppointmentDetail = {
  available: boolean;
  row: AppointmentRow | null;
};

export async function getAppointment(
  appointmentId: string,
): Promise<AppointmentDetail> {
  const ctx = await requirePermission("appointments.manage");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select("*")
    .eq("id", appointmentId)
    .eq("organization_id", ctx.organization.id)
    .single();
  if (error) {
    if (isMissingTable(error)) return { available: false, row: null };
    return { available: true, row: null };
  }
  return { available: true, row: data as AppointmentRow };
}
