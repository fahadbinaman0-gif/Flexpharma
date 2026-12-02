import { describe, expect, it } from "vitest";
import {
  createStaffSchema,
  staffRoleSchema,
  staffStatusSchema,
} from "@/lib/validation/staff";

describe("Phase 11 staff validation (owner-created staff)", () => {
  const valid = {
    name: "Mina Akter",
    email: "mina@example.com",
    role: "staff",
    password: "Staff1234",
  } as const;

  it("accepts a staff member and a manager with an owner-set password", () => {
    expect(createStaffSchema.safeParse(valid).success).toBe(true);
    expect(
      createStaffSchema.safeParse({
        ...valid,
        email: "Rahim@Example.com",
        role: "manager",
      }).success,
    ).toBe(true);
  });

  it("lowercases and trims the email", () => {
    const parsed = createStaffSchema.safeParse({
      ...valid,
      email: "  Mina@Example.com ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("mina@example.com");
    }
  });

  it("rejects a bad email, a missing role, and the owner role", () => {
    expect(
      createStaffSchema.safeParse({ ...valid, email: "not-an-email" }).success,
    ).toBe(false);
    expect(
      createStaffSchema.safeParse({ ...valid, role: undefined }).success,
    ).toBe(false);
    expect(
      createStaffSchema.safeParse({ ...valid, role: "owner" }).success,
    ).toBe(false);
    expect(staffRoleSchema.safeParse("owner").success).toBe(false);
  });

  it("rejects an empty name and a weak password", () => {
    expect(
      createStaffSchema.safeParse({ ...valid, name: "  " }).success,
    ).toBe(false);
    // Shorter than 8 characters.
    expect(
      createStaffSchema.safeParse({ ...valid, password: "Abc123" }).success,
    ).toBe(false);
    // Letters only, no number.
    expect(
      createStaffSchema.safeParse({ ...valid, password: "Password" }).success,
    ).toBe(false);
    // Numbers only, no letter.
    expect(
      createStaffSchema.safeParse({ ...valid, password: "12345678" }).success,
    ).toBe(false);
  });

  it("allows only active/disabled as a staff status change", () => {
    expect(staffStatusSchema.safeParse("active").success).toBe(true);
    expect(staffStatusSchema.safeParse("disabled").success).toBe(true);
    // 'invited' is a legacy status from the old invite flow, never set
    // by a status button.
    expect(staffStatusSchema.safeParse("invited").success).toBe(false);
  });
});
