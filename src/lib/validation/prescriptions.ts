import { z } from "zod";

/**
 * Prescription validation (owner design 2026-12-11: photo + a few
 * typed fields). Client-side form validation only — the server
 * action and the database re-check every rule.
 *
 * Patient name and phone are required (the refill reminder needs a
 * number to reach); doctor name, note and refill days are optional.
 * The photo itself is a File in the form data, validated separately
 * (src/lib/prescriptions.ts) on both client and server.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

const optionalRefillDays = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined || value === "") return null;
    return typeof value === "number" ? value : Number(value);
  })
  .refine(
    (value) =>
      value === null ||
      (Number.isInteger(value) && value >= 1 && value <= 365),
    { message: "Refill days must be between 1 and 365" },
  );

export const prescriptionSchema = z.object({
  patientName: z
    .string()
    .trim()
    .min(1, "Enter the patient name")
    .max(200),
  patientPhone: z
    .string()
    .trim()
    .min(1, "Enter the patient phone")
    .max(30),
  doctorName: optionalText(200),
  note: optionalText(1000),
  refillDays: optionalRefillDays,
});

export type PrescriptionFormValues = z.input<typeof prescriptionSchema>;
