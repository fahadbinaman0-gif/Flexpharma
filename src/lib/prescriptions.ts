import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

/**
 * Prescription helpers (pure, unit-testable): refill-due maths,
 * the WhatsApp refill reminder link, and photo validation.
 *
 * Dates are ISO calendar dates (YYYY-MM-DD) in Asia/Dhaka. The maths
 * runs on UTC midnights of those calendar dates, so a timezone can
 * never shift a due date by a day.
 */

/** A refill counts as "due" from this many days before the due date. */
export const REFILL_DUE_WINDOW_DAYS = 3;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseISODate(iso: string): number | null {
  if (!ISO_DATE.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  // Reject impossible dates (2026-02-31 rolls over in Date.UTC).
  if (
    back.getUTCFullYear() !== y ||
    back.getUTCMonth() !== m - 1 ||
    back.getUTCDate() !== d
  ) {
    return null;
  }
  return ms;
}

function toISODate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** prescriptionDate + refillDays, or null when either is missing/bad. */
export function refillDueDate(
  prescriptionDate: string | null | undefined,
  refillDays: number | null | undefined,
): string | null {
  if (!prescriptionDate || !refillDays || refillDays < 1) return null;
  const start = parseISODate(prescriptionDate);
  if (start === null) return null;
  return toISODate(start + refillDays * 86_400_000);
}

/** Whole days from `fromISO` to `toISO` (negative when toISO is past). */
export function daysBetweenISO(fromISO: string, toISO: string): number | null {
  const from = parseISODate(fromISO);
  const to = parseISODate(toISO);
  if (from === null || to === null) return null;
  return Math.round((to - from) / 86_400_000);
}

export type RefillStatus =
  | { kind: "none" }
  | { kind: "overdue"; daysUntil: number }
  | { kind: "today"; daysUntil: 0 }
  | { kind: "soon"; daysUntil: number }
  | { kind: "upcoming"; daysUntil: number };

/**
 * Where a refill stands today. "soon" = due within the reminder
 * window (default 3 days); overdue/today/soon together are the
 * refill-due list the shopkeeper works from.
 */
export function refillStatus(
  dueDate: string | null | undefined,
  todayISO: string,
  windowDays: number = REFILL_DUE_WINDOW_DAYS,
): RefillStatus {
  if (!dueDate) return { kind: "none" };
  const daysUntil = daysBetweenISO(todayISO, dueDate);
  if (daysUntil === null) return { kind: "none" };
  if (daysUntil < 0) return { kind: "overdue", daysUntil };
  if (daysUntil === 0) return { kind: "today", daysUntil: 0 };
  if (daysUntil <= windowDays) return { kind: "soon", daysUntil };
  return { kind: "upcoming", daysUntil };
}

/** True when the patient belongs on the refill-due list. */
export function isRefillDue(status: RefillStatus): boolean {
  return (
    status.kind === "overdue" ||
    status.kind === "today" ||
    status.kind === "soon"
  );
}

/**
 * One-tap WhatsApp refill reminder. The message template comes from
 * the dictionary (EN/BN by locale) with {patient} and {pharmacy}
 * placeholders; the link goes straight to the patient's chat when
 * the number is a valid Bangladeshi mobile, otherwise WhatsApp asks
 * the shopkeeper to pick a recipient (never guess a stranger).
 * Nothing is sent automatically — the shopkeeper taps and sends.
 */
export function buildRefillWhatsAppUrl(args: {
  template: string;
  patientName: string;
  pharmacyName: string;
  patientPhone: string | null | undefined;
}): string {
  const message = args.template
    .replaceAll("{patient}", args.patientName)
    .replaceAll("{pharmacy}", args.pharmacyName);
  return buildWhatsAppShareUrl(message, args.patientPhone ?? null);
}

/** Accepted prescription photo types → file extension. */
export const PRESCRIPTION_PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Hard upload cap, mirrored by the storage bucket limit in
 * migration 0045. The form downscales phone photos well below this
 * before upload; the cap only stops pathological files.
 */
export const PRESCRIPTION_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

export function validatePrescriptionPhoto(file: {
  type: string;
  size: number;
}): "type" | "size" | null {
  if (!PRESCRIPTION_PHOTO_TYPES[file.type]) return "type";
  if (file.size <= 0 || file.size > PRESCRIPTION_PHOTO_MAX_BYTES) {
    return "size";
  }
  return null;
}

/** Strip characters that would break a PostgREST ilike filter. */
export function sanitizePrescriptionTerm(term: string): string {
  return term.replace(/[%(),.]/g, " ").trim().slice(0, 100);
}
