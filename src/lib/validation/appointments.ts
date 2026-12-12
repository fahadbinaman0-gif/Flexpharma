import { z } from "zod";
import { dhakaWallTimeToISO } from "@/lib/appointments";

/**
 * Appointment validation (simple v1, 2026-12-11). Client-side form
 * validation only — the server action and the database re-check
 * every rule.
 *
 * Patient name and the date/time are required. The phone is
 * OPTIONAL (a walk-in booking at the counter must not be blocked),
 * but the form encourages it: without a valid Bangladeshi mobile
 * there is no WhatsApp reminder button. Doctor/service and note
 * are optional.
 *
 * appointmentAt is the datetime-local wall-clock string, always
 * read as Asia/Dhaka time (see src/lib/appointments.ts). The
 * one-year-past / two-years-future bounds are checked on the
 * server, where "now" is trustworthy.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

export const appointmentSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(1, "Enter the patient name")
    .max(200),
  patientPhone: optionalText(30),
  doctorName: optionalText(200),
  note: optionalText(1000),
  appointmentAt: z
    .string()
    .trim()
    .min(1, "Choose the date and time")
    .refine((value) => dhakaWallTimeToISO(value) !== null, {
      message: "Choose a valid date and time",
    }),
});

export type AppointmentFormValues = z.input<typeof appointmentSchema>;
