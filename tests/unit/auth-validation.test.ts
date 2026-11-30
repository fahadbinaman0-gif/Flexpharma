import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

describe("login validation", () => {
  it("accepts a valid email and password", () => {
    expect(
      loginSchema.safeParse({ email: "owner@pharmacy.com", password: "secret123" })
        .success,
    ).toBe(true);
  });

  it("rejects an invalid email and an empty password", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(
      false,
    );
    expect(
      loginSchema.safeParse({ email: "owner@pharmacy.com", password: "" }).success,
    ).toBe(false);
  });
});

describe("register validation", () => {
  const valid = {
    fullName: "Fahad Bin Aman",
    pharmacyName: "Al-Noor Pharmacy",
    phone: "01712345678",
    email: "owner@pharmacy.com",
    password: "secret123",
    confirmPassword: "secret123",
  };

  it("accepts valid input, including +880 phone format", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    expect(
      registerSchema.safeParse({ ...valid, phone: "+8801712345678" }).success,
    ).toBe(true);
  });

  it("rejects mismatched passwords", () => {
    expect(
      registerSchema.safeParse({ ...valid, confirmPassword: "different" }).success,
    ).toBe(false);
  });

  it("rejects invalid Bangladesh phone numbers", () => {
    expect(registerSchema.safeParse({ ...valid, phone: "12345" }).success).toBe(
      false,
    );
    expect(
      registerSchema.safeParse({ ...valid, phone: "01712345" }).success,
    ).toBe(false);
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(
      registerSchema.safeParse({
        ...valid,
        password: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);
  });
});
