import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  appointmentTimeProblem,
  buildAppointmentWhatsAppUrl,
  canTransitionAppointment,
  dhakaDateOf,
  dhakaWallTimeToISO,
  groupAppointments,
  isOverdueAppointment,
  isoToDhakaWallTime,
  sanitizeAppointmentTerm,
  type AppointmentLike,
} from "@/lib/appointments";
import { appointmentSchema } from "@/lib/validation/appointments";
import { resolveModuleAccess } from "@/lib/server/module-access";
import { dictionaries } from "@/lib/i18n/dictionary";

/**
 * Appointments module guards: Dhaka wall-clock conversion,
 * Today/Upcoming/Past grouping across Dhaka midnight, the overdue
 * flag, status transitions, the WhatsApp reminder, validation,
 * permission defaults, and the privacy wiring (module-switch RLS,
 * server-side permission checks). Static wiring checks do NOT
 * prove the policies against a live database — that needs
 * migration 0047 applied and a signed-in click-through.
 */

const migration = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0047_appointments.sql",
  ),
  "utf8",
);
const navigation = readFileSync(
  path.resolve(__dirname, "../../src/lib/navigation.ts"),
  "utf8",
);
const reads = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/appointments.ts"),
  "utf8",
);
const actions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/appointment-actions.ts"),
  "utf8",
);

describe("Dhaka wall-clock conversion", () => {
  it("reads the picked time as Asia/Dhaka, whatever the device zone", () => {
    // 10:00 in Dhaka (UTC+6) is 04:00 UTC.
    expect(dhakaWallTimeToISO("2026-12-12T10:00")).toBe(
      "2026-12-12T04:00:00.000Z",
    );
    // Early-morning Dhaka time is still the previous UTC day.
    expect(dhakaWallTimeToISO("2026-12-12T00:30")).toBe(
      "2026-12-11T18:30:00.000Z",
    );
    expect(dhakaWallTimeToISO("2026-12-12T10:00:30")).toBe(
      "2026-12-12T04:00:30.000Z",
    );
  });

  it("round-trips through the edit-form value", () => {
    expect(isoToDhakaWallTime("2026-12-12T04:00:00.000Z")).toBe(
      "2026-12-12T10:00",
    );
    expect(isoToDhakaWallTime("2026-12-11T18:30:00.000Z")).toBe(
      "2026-12-12T00:30",
    );
    expect(isoToDhakaWallTime("not-a-date")).toBeNull();
  });

  it("rejects impossible dates and times", () => {
    expect(dhakaWallTimeToISO("2026-02-31T10:00")).toBeNull();
    expect(dhakaWallTimeToISO("2026-12-12T25:00")).toBeNull();
    expect(dhakaWallTimeToISO("2026-12-12")).toBeNull();
    expect(dhakaWallTimeToISO("")).toBeNull();
  });

  it("dhakaDateOf uses the Dhaka calendar day, not UTC", () => {
    // 18:30 UTC on 11 Dec is already 12 Dec in Dhaka.
    expect(dhakaDateOf("2026-12-11T18:30:00.000Z")).toBe("2026-12-12");
    expect(dhakaDateOf("2026-12-11T17:59:00.000Z")).toBe("2026-12-11");
  });
});

describe("Grouping across Dhaka midnight", () => {
  // Now: 12 Dec 2026, 09:00 Dhaka = 03:00 UTC.
  const now = new Date("2026-12-12T03:00:00.000Z");
  const today = "2026-12-12";
  const appt = (
    id: string,
    wallTime: string,
    status: AppointmentLike["status"] = "scheduled",
  ): AppointmentLike => ({
    id,
    appointmentAt: dhakaWallTimeToISO(wallTime) as string,
    status,
  });

  it("puts overdue, today, upcoming and past in the right groups", () => {
    const groups = groupAppointments(
      [
        appt("tomorrow", "2026-12-13T10:00"),
        appt("today-later", "2026-12-12T15:00"),
        appt("yesterday-open", "2026-12-11T10:00"),
        appt("today-done", "2026-12-12T08:00", "done"),
        appt("yesterday-done", "2026-12-11T09:00", "done"),
        appt("future-cancelled", "2026-12-20T10:00", "cancelled"),
        appt("old-no-show", "2026-12-01T10:00", "no_show"),
      ],
      today,
      now,
    );
    // Overdue first, then today's scheduled, then today's finished.
    expect(groups.today.map((a) => a.id)).toEqual([
      "yesterday-open",
      "today-later",
      "today-done",
    ]);
    expect(groups.upcoming.map((a) => a.id)).toEqual(["tomorrow"]);
    // Most recent first; a future cancelled one is past work.
    expect(groups.past.map((a) => a.id)).toEqual([
      "future-cancelled",
      "yesterday-done",
      "old-no-show",
    ]);
  });

  it("an appointment just after Dhaka midnight is tomorrow, not today", () => {
    // 00:30 Dhaka on 13 Dec is 18:30 UTC on 12 Dec — UTC date is
    // still "today", Dhaka date is not.
    const groups = groupAppointments(
      [appt("after-midnight", "2026-12-13T00:30")],
      today,
      now,
    );
    expect(groups.upcoming.map((a) => a.id)).toEqual(["after-midnight"]);
    expect(groups.today).toEqual([]);
  });

  it("sorts upcoming soonest-first", () => {
    const groups = groupAppointments(
      [
        appt("later", "2026-12-15T10:00"),
        appt("sooner", "2026-12-13T09:00"),
        appt("soonest", "2026-12-12T23:00"),
      ],
      today,
      now,
    );
    expect(groups.today.map((a) => a.id)).toEqual(["soonest"]);
    expect(groups.upcoming.map((a) => a.id)).toEqual(["sooner", "later"]);
  });
});

describe("Overdue flag", () => {
  const now = new Date("2026-12-12T03:00:00.000Z"); // 09:00 Dhaka
  it("flags only scheduled appointments whose time has passed", () => {
    expect(
      isOverdueAppointment(
        { id: "1", appointmentAt: "2026-12-12T02:00:00.000Z", status: "scheduled" },
        now,
      ),
    ).toBe(true);
    expect(
      isOverdueAppointment(
        { id: "2", appointmentAt: "2026-12-12T04:00:00.000Z", status: "scheduled" },
        now,
      ),
    ).toBe(false);
    expect(
      isOverdueAppointment(
        { id: "3", appointmentAt: "2026-12-12T02:00:00.000Z", status: "done" },
        now,
      ),
    ).toBe(false);
    expect(
      isOverdueAppointment(
        { id: "4", appointmentAt: "2026-12-12T02:00:00.000Z", status: "no_show" },
        now,
      ),
    ).toBe(false);
  });
});

describe("Status transitions", () => {
  it("scheduled can finish any way; finished can only reopen", () => {
    expect(canTransitionAppointment("scheduled", "done")).toBe(true);
    expect(canTransitionAppointment("scheduled", "cancelled")).toBe(true);
    expect(canTransitionAppointment("scheduled", "no_show")).toBe(true);
    expect(canTransitionAppointment("done", "scheduled")).toBe(true);
    expect(canTransitionAppointment("cancelled", "scheduled")).toBe(true);
    expect(canTransitionAppointment("no_show", "scheduled")).toBe(true);
    expect(canTransitionAppointment("done", "cancelled")).toBe(false);
    expect(canTransitionAppointment("cancelled", "done")).toBe(false);
    expect(canTransitionAppointment("scheduled", "scheduled")).toBe(false);
  });
});

describe("WhatsApp appointment reminder", () => {
  it("opens the patient's chat with date, time and pharmacy filled in", () => {
    const url = buildAppointmentWhatsAppUrl({
      template: dictionaries.en.appointments.whatsappMessage,
      patientName: "Rahim Uddin",
      pharmacyName: "Flexpharma Medicine",
      dateText: "13 Dec 2026",
      timeText: "10:00",
      patientPhone: "01712345678",
    });
    expect(url?.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
    const text = decodeURIComponent(url as string);
    expect(text).toContain("Rahim Uddin");
    expect(text).toContain("Flexpharma Medicine");
    expect(text).toContain("13 Dec 2026");
    expect(text).toContain("10:00");
    expect(text).not.toContain("{");
  });

  it("Bangla template fills every placeholder too", () => {
    const url = buildAppointmentWhatsAppUrl({
      template: dictionaries.bn.appointments.whatsappMessage,
      patientName: "রহিম উদ্দিন",
      pharmacyName: "Flexpharma Medicine",
      dateText: "১৩ ডিসে ২০২৬",
      timeText: "১০:০০",
      patientPhone: "+880 1712-345678",
    });
    expect(url?.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
    expect(decodeURIComponent(url as string)).not.toContain("{");
  });

  it("hides the button without a valid BD mobile (no picker fallback)", () => {
    const base = {
      template: dictionaries.en.appointments.whatsappMessage,
      patientName: "Rahim Uddin",
      pharmacyName: "Flexpharma Medicine",
      dateText: "13 Dec 2026",
      timeText: "10:00",
    };
    expect(buildAppointmentWhatsAppUrl({ ...base, patientPhone: null })).toBeNull();
    expect(buildAppointmentWhatsAppUrl({ ...base, patientPhone: "" })).toBeNull();
    expect(buildAppointmentWhatsAppUrl({ ...base, patientPhone: "123" })).toBeNull();
  });
});

describe("Appointment form validation", () => {
  it("accepts name + date/time with everything else blank", () => {
    const parsed = appointmentSchema.safeParse({
      patientName: "Rahim Uddin",
      patientPhone: "",
      doctorName: "",
      note: "",
      appointmentAt: "2026-12-13T10:00",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.patientPhone).toBeNull();
      expect(parsed.data.doctorName).toBeNull();
    }
  });

  it("requires patient name and a real date/time; phone stays optional", () => {
    expect(
      appointmentSchema.safeParse({
        patientName: "",
        appointmentAt: "2026-12-13T10:00",
      }).success,
    ).toBe(false);
    expect(
      appointmentSchema.safeParse({ patientName: "Rahim", appointmentAt: "" })
        .success,
    ).toBe(false);
    expect(
      appointmentSchema.safeParse({
        patientName: "Rahim",
        appointmentAt: "2026-02-31T10:00",
      }).success,
    ).toBe(false);
    expect(
      appointmentSchema.safeParse({
        patientName: "Rahim",
        appointmentAt: "2026-12-13T10:00",
      }).success,
    ).toBe(true);
  });

  it("bounds the booking time to one year past / two years future", () => {
    const now = new Date("2026-12-12T03:00:00.000Z");
    expect(appointmentTimeProblem("2026-12-13T04:00:00.000Z", now)).toBeNull();
    expect(appointmentTimeProblem("2026-12-11T04:00:00.000Z", now)).toBeNull();
    expect(appointmentTimeProblem("2020-01-01T04:00:00.000Z", now)).toBe(
      "too-past",
    );
    expect(appointmentTimeProblem("2035-01-01T04:00:00.000Z", now)).toBe(
      "too-future",
    );
    expect(appointmentTimeProblem("junk", now)).toBe("invalid");
  });

  it("sanitizes search terms for ilike", () => {
    expect(sanitizeAppointmentTerm("rahim%(),.")).toBe("rahim");
  });
});

describe("Permission defaults", () => {
  it("Manager ON, Staff OFF by default; stored toggle is authority", () => {
    expect(resolveModuleAccess("manager", "appointments.manage", {})).toBe(true);
    expect(resolveModuleAccess("staff", "appointments.manage", {})).toBe(false);
    expect(
      resolveModuleAccess("staff", "appointments.manage", {
        "appointments.manage": true,
      }),
    ).toBe(true);
    expect(
      resolveModuleAccess("manager", "appointments.manage", {
        "appointments.manage": false,
      }),
    ).toBe(false);
    expect(
      resolveModuleAccess("owner", "appointments.manage", {
        "appointments.manage": false,
      }),
    ).toBe(true);
  });
});

describe("Appointment privacy wiring", () => {
  it("migration 0047 keeps Section A and adds the module + table + RLS", () => {
    // Section A (welcome setup) untouched.
    expect(migration).toContain("welcome_setup_dismissed_at");
    expect(migration).toContain("public.dismiss_welcome_setup");
    // Section B: 10th module, helper, table, policies.
    expect(migration).toContain("'appointments.manage'");
    expect(migration).toContain("'prescriptions.manage'");
    expect(migration).toContain("public.can_access_appointments");
    expect(migration).toContain("create table if not exists public.appointments");
    expect(migration).toContain(
      "check (status in ('scheduled', 'done', 'cancelled', 'no_show'))",
    );
    expect(migration).toContain("appointment_at timestamptz not null");
    expect(migration).toContain('"appointments_select_module"');
    expect(migration).toContain('"appointments_delete_owner_manager"');
    expect(migration).toContain(
      "revoke all on function public.can_access_appointments(uuid) from anon",
    );
  });

  it("sidebar item carries the appointments permission", () => {
    expect(navigation).toContain('href: "/appointments"');
    expect(navigation).toContain('permission: "appointments.manage"');
  });

  it("server reads and actions enforce the module permission", () => {
    expect(reads).toContain('requirePermission("appointments.manage")');
    expect(reads).toContain('.from("appointments")');
    expect(actions).toContain('requirePermission("appointments.manage")');
    expect(actions).toContain('.from("appointments")');
    // No hard delete in the app — cancelling is a status.
    expect(actions).not.toContain(".delete()");
  });
});
