import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildRefillWhatsAppUrl,
  daysBetweenISO,
  isRefillDue,
  refillDueDate,
  refillStatus,
  sanitizePrescriptionTerm,
  validatePrescriptionPhoto,
} from "@/lib/prescriptions";
import { prescriptionSchema } from "@/lib/validation/prescriptions";

/**
 * Prescription module guards: refill-due maths, the WhatsApp
 * reminder link, photo validation, form validation, and the
 * privacy wiring (private bucket, module-switch RLS, server-side
 * permission checks). Static wiring checks do NOT prove the
 * policies against a live database — that needs migration 0045
 * applied and a signed-in click-through.
 */

const migration = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0045_prescriptions.sql",
  ),
  "utf8",
);
const navigation = readFileSync(
  path.resolve(__dirname, "../../src/lib/navigation.ts"),
  "utf8",
);
const reads = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/prescriptions.ts"),
  "utf8",
);
const actions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/prescription-actions.ts"),
  "utf8",
);

describe("Refill due date maths", () => {
  it("adds refill days to the prescription date", () => {
    expect(refillDueDate("2026-12-11", 30)).toBe("2027-01-10");
    expect(refillDueDate("2026-12-11", 1)).toBe("2026-12-12");
    expect(refillDueDate("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("returns null without a date or refill days", () => {
    expect(refillDueDate(null, 30)).toBeNull();
    expect(refillDueDate("2026-12-11", null)).toBeNull();
    expect(refillDueDate("2026-12-11", 0)).toBeNull();
    expect(refillDueDate("not-a-date", 30)).toBeNull();
    expect(refillDueDate("2026-02-31", 30)).toBeNull();
  });

  it("counts whole days between calendar dates", () => {
    expect(daysBetweenISO("2026-12-11", "2026-12-14")).toBe(3);
    expect(daysBetweenISO("2026-12-11", "2026-12-11")).toBe(0);
    expect(daysBetweenISO("2026-12-11", "2026-12-01")).toBe(-10);
  });
});

describe("Refill status", () => {
  const today = "2026-12-11";

  it("classifies overdue, today, soon and upcoming", () => {
    expect(refillStatus("2026-12-01", today)).toEqual({
      kind: "overdue",
      daysUntil: -10,
    });
    expect(refillStatus("2026-12-11", today)).toEqual({
      kind: "today",
      daysUntil: 0,
    });
    expect(refillStatus("2026-12-12", today).kind).toBe("soon");
    expect(refillStatus("2026-12-14", today).kind).toBe("soon");
    expect(refillStatus("2026-12-15", today).kind).toBe("upcoming");
    expect(refillStatus(null, today)).toEqual({ kind: "none" });
  });

  it("the due list is overdue + today + within 3 days", () => {
    expect(isRefillDue(refillStatus("2026-12-01", today))).toBe(true);
    expect(isRefillDue(refillStatus("2026-12-11", today))).toBe(true);
    expect(isRefillDue(refillStatus("2026-12-14", today))).toBe(true);
    expect(isRefillDue(refillStatus("2026-12-15", today))).toBe(false);
    expect(isRefillDue(refillStatus(null, today))).toBe(false);
  });
});

describe("WhatsApp refill reminder", () => {
  const template =
    "Assalamu alaikum {patient}, this is {pharmacy}. Your medicine is due for refill.";

  it("opens the patient's chat for a valid BD number", () => {
    const url = buildRefillWhatsAppUrl({
      template,
      patientName: "Rahim Uddin",
      pharmacyName: "Flexpharma Medicine",
      patientPhone: "01712345678",
    });
    expect(url.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("Rahim Uddin");
    expect(decodeURIComponent(url)).toContain("Flexpharma Medicine");
  });

  it("falls back to recipient picker for a malformed number", () => {
    const url = buildRefillWhatsAppUrl({
      template,
      patientName: "Rahim Uddin",
      pharmacyName: "Flexpharma Medicine",
      patientPhone: "123",
    });
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
  });
});

describe("Photo validation", () => {
  it("accepts JPG/PNG/WebP within the cap", () => {
    expect(validatePrescriptionPhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validatePrescriptionPhoto({ type: "image/png", size: 1000 })).toBeNull();
    expect(validatePrescriptionPhoto({ type: "image/webp", size: 1000 })).toBeNull();
  });

  it("rejects other types and oversized files", () => {
    expect(validatePrescriptionPhoto({ type: "application/pdf", size: 1000 })).toBe("type");
    expect(
      validatePrescriptionPhoto({ type: "image/jpeg", size: 11 * 1024 * 1024 }),
    ).toBe("size");
    expect(validatePrescriptionPhoto({ type: "image/jpeg", size: 0 })).toBe("size");
  });
});

describe("Prescription form validation", () => {
  it("accepts photo-entry fields with optional doctor/refill", () => {
    const parsed = prescriptionSchema.safeParse({
      patientName: "Rahim Uddin",
      patientPhone: "01712345678",
      doctorName: "",
      note: "",
      refillDays: "30",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.doctorName).toBeNull();
      expect(parsed.data.refillDays).toBe(30);
    }
  });

  it("requires patient name and phone, bounds refill days", () => {
    expect(
      prescriptionSchema.safeParse({ patientName: "", patientPhone: "017" })
        .success,
    ).toBe(false);
    expect(
      prescriptionSchema.safeParse({ patientName: "Rahim", patientPhone: "" })
        .success,
    ).toBe(false);
    expect(
      prescriptionSchema.safeParse({
        patientName: "Rahim",
        patientPhone: "01712345678",
        refillDays: "400",
      }).success,
    ).toBe(false);
    expect(
      prescriptionSchema.safeParse({
        patientName: "Rahim",
        patientPhone: "01712345678",
        refillDays: "",
      }).success,
    ).toBe(true);
  });

  it("sanitizes search terms for ilike", () => {
    expect(sanitizePrescriptionTerm("rahim%(),.")).toBe("rahim");
  });
});

describe("Prescription privacy wiring", () => {
  it("migration 0045 creates a private bucket and module-switch RLS", () => {
    expect(migration).toContain("create table if not exists public.prescriptions");
    expect(migration).toContain("refill_due_date date generated always as");
    expect(migration).toContain("'prescriptions.manage'");
    expect(migration).toContain("public.can_access_prescriptions");
    // Private bucket: public = false, never a public read policy.
    expect(migration).toContain("'prescriptions',\n  'prescriptions',\n  false,");
    expect(migration).toContain('"prescriptions_photo_read"');
    expect(migration).not.toContain("getPublicUrl");
    // Delete is Owner/Manager only.
    expect(migration).toContain('"prescriptions_delete_owner_manager"');
  });

  it("sidebar item carries the prescriptions permission", () => {
    expect(navigation).toContain('href: "/prescriptions"');
    expect(navigation).toContain('permission: "prescriptions.manage"');
  });

  it("server reads and actions enforce the module permission", () => {
    expect(reads).toContain('requirePermission("prescriptions.manage")');
    expect(reads).toContain("createSignedUrl");
    expect(actions).toContain('requirePermission("prescriptions.manage")');
    expect(actions).toContain('.from("prescriptions")');
    expect(actions).not.toContain("getPublicUrl");
  });
});
