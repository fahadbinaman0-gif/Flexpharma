import { DHAKA_TIME_ZONE } from "@/lib/dates";
import { buildWhatsAppShareUrl, normalizeBdPhone } from "@/lib/whatsapp";

/**
 * Appointment helpers (pure, unit-testable): Dhaka wall-clock
 * conversion, Today / Upcoming / Past grouping, the overdue flag,
 * status transitions, and the WhatsApp reminder link.
 *
 * Times are stored as timestamptz (UTC instants) and always entered
 * and displayed in Asia/Dhaka. The form's datetime-local value is a
 * Dhaka wall-clock string ("YYYY-MM-DDTHH:mm"); converting it here —
 * never via the browser's own timezone — means a phone set to
 * another timezone still books the time the shopkeeper picked.
 * Asia/Dhaka has kept a fixed UTC+06:00 offset since 2009 (no DST),
 * so the conversion is exact arithmetic, not a guess.
 */

export type AppointmentStatus =
  | "scheduled"
  | "done"
  | "cancelled"
  | "no_show";

export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  "scheduled",
  "done",
  "cancelled",
  "no_show",
];

export function isAppointmentStatus(
  value: string,
): value is AppointmentStatus {
  return (APPOINTMENT_STATUSES as string[]).includes(value);
}

/**
 * Status flow: a scheduled appointment can be marked done,
 * cancelled, or no-show. A finished one can only be reopened to
 * scheduled (undo a mistake) — never flipped straight to another
 * finished state, so the history stays honest. Same-status is not
 * a transition.
 */
export function canTransitionAppointment(
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  if (from === to) return false;
  if (from === "scheduled") return true;
  return to === "scheduled";
}

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * "YYYY-MM-DDTHH:mm" as Dhaka wall time → UTC ISO instant, or null
 * when the string is not a real calendar date/time (2026-02-31,
 * 25:00, …). Seconds, if present, are kept.
 */
export function dhakaWallTimeToISO(wallTime: string): string | null {
  const match = WALL_TIME.exec(wallTime.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  const [year, month, day, hour, minute, second] = [
    Number(y),
    Number(mo),
    Number(d),
    Number(h),
    Number(mi),
    Number(s ?? "0"),
  ];
  if (hour > 23 || minute > 59 || second > 59) return null;
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const back = new Date(utcMs);
  // Reject impossible dates (2026-02-31 rolls over in Date.UTC).
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    return null;
  }
  return new Date(utcMs - DHAKA_OFFSET_MS).toISOString();
}

/**
 * A stored instant → "YYYY-MM-DDTHH:mm" Dhaka wall time, the value
 * a datetime-local input needs for the edit form. Null on bad input.
 */
export function isoToDhakaWallTime(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: DHAKA_TIME_ZONE,
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const [year, month, day, hour, minute] = [
    get("year"),
    get("month"),
    get("day"),
    get("hour"),
    get("minute"),
  ];
  if (!year || !month || !day || !hour || !minute) return null;
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** Dhaka calendar date (YYYY-MM-DD) of a stored instant, or null. */
export function dhakaDateOf(iso: string): string | null {
  const wall = isoToDhakaWallTime(iso);
  return wall ? wall.slice(0, 10) : null;
}

/**
 * Sensible booking bounds: at most one year in the past (recording
 * a visit that already happened) and at most two years ahead.
 * Anything further is a typo (wrong year), not an appointment.
 */
export const APPOINTMENT_PAST_LIMIT_MS = 365 * 86_400_000;
export const APPOINTMENT_FUTURE_LIMIT_MS = 2 * 365 * 86_400_000;

export function appointmentTimeProblem(
  iso: string,
  now: Date,
): "invalid" | "too-past" | "too-future" | null {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "invalid";
  if (ms < now.getTime() - APPOINTMENT_PAST_LIMIT_MS) return "too-past";
  if (ms > now.getTime() + APPOINTMENT_FUTURE_LIMIT_MS) return "too-future";
  return null;
}

export type AppointmentLike = {
  id: string;
  appointmentAt: string;
  status: AppointmentStatus;
};

/**
 * Overdue = still scheduled but its time has passed. It is only
 * ever flagged — never auto-changed to no-show; the shopkeeper
 * decides what actually happened.
 */
export function isOverdueAppointment(
  appointment: AppointmentLike,
  now: Date,
): boolean {
  if (appointment.status !== "scheduled") return false;
  const ms = new Date(appointment.appointmentAt).getTime();
  return !Number.isNaN(ms) && ms < now.getTime();
}

export type AppointmentGroups<T extends AppointmentLike> = {
  today: T[];
  upcoming: T[];
  past: T[];
};

/**
 * Group for the list page, by Dhaka calendar day:
 * - Today: overdue scheduled appointments first (they need action
 *   now — flagged, not hidden in Past), then today's appointments,
 *   scheduled first by time, finished ones after.
 * - Upcoming: future scheduled appointments, soonest first.
 * - Past: everything finished (done / cancelled / no-show) that is
 *   not today, most recent first. A finished appointment dated in
 *   the future (marked done early) also lands here — it is not
 *   upcoming work any more.
 */
export function groupAppointments<T extends AppointmentLike>(
  appointments: T[],
  todayDhakaISO: string,
  now: Date,
): AppointmentGroups<T> {
  const today: T[] = [];
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const appointment of appointments) {
    const date = dhakaDateOf(appointment.appointmentAt);
    if (!date) {
      past.push(appointment);
    } else if (date === todayDhakaISO) {
      today.push(appointment);
    } else if (date > todayDhakaISO && appointment.status === "scheduled") {
      upcoming.push(appointment);
    } else if (date < todayDhakaISO && appointment.status === "scheduled") {
      // Overdue and still open: it belongs with today's work.
      today.push(appointment);
    } else {
      past.push(appointment);
    }
  }
  const byTimeAsc = (a: T, b: T) =>
    a.appointmentAt.localeCompare(b.appointmentAt);
  today.sort((a, b) => {
    const aOverdue = isOverdueAppointment(a, now);
    const bOverdue = isOverdueAppointment(b, now);
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    const aOpen = a.status === "scheduled";
    const bOpen = b.status === "scheduled";
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    return byTimeAsc(a, b);
  });
  upcoming.sort(byTimeAsc);
  past.sort((a, b) => b.appointmentAt.localeCompare(a.appointmentAt));
  return { today, upcoming, past };
}

/**
 * One-tap WhatsApp appointment reminder. The template comes from
 * the dictionary (EN/BN by locale) with {patient}, {pharmacy},
 * {date} and {time} placeholders; date/time arrive pre-formatted
 * in Dhaka time and the page locale. Like the baki reminder there
 * is no share-picker fallback: without a valid Bangladeshi mobile
 * the button is hidden (null), so a patient reminder can never be
 * aimed at a stranger by accident. Nothing is sent automatically —
 * the shopkeeper taps and sends.
 */
export function buildAppointmentWhatsAppUrl(args: {
  template: string;
  patientName: string;
  pharmacyName: string;
  dateText: string;
  timeText: string;
  patientPhone: string | null | undefined;
}): string | null {
  if (!normalizeBdPhone(args.patientPhone ?? null)) return null;
  const message = args.template
    .replaceAll("{patient}", args.patientName)
    .replaceAll("{pharmacy}", args.pharmacyName)
    .replaceAll("{date}", args.dateText)
    .replaceAll("{time}", args.timeText);
  return buildWhatsAppShareUrl(message, args.patientPhone ?? null);
}

/** Strip characters that would break a PostgREST ilike filter. */
export function sanitizeAppointmentTerm(term: string): string {
  return term.replace(/[%(),.]/g, " ").trim().slice(0, 100);
}
