import { describe, expect, it } from "vitest";
import {
  createPharmacySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "@/lib/validation/onboarding";

describe("create pharmacy validation", () => {
  const valid = {
    pharmacyName: "Al-Noor Pharmacy",
    phone: "01712345678",
    address: "Main Road, Cumilla",
    branchName: "Al-Noor Pharmacy — Main Branch",
    branchAddress: "Main Road, Cumilla",
  };

  it("accepts valid input, including +880 phone format", () => {
    expect(createPharmacySchema.safeParse(valid).success).toBe(true);
    expect(
      createPharmacySchema.safeParse({ ...valid, phone: "+8801712345678" }).success,
    ).toBe(true);
  });

  it("accepts a missing optional branch address", () => {
    const { pharmacyName, phone, address, branchName } = valid;
    expect(
      createPharmacySchema.safeParse({ pharmacyName, phone, address, branchName })
        .success,
    ).toBe(true);
  });

  it("rejects an invalid Bangladesh phone number", () => {
    expect(
      createPharmacySchema.safeParse({ ...valid, phone: "12345" }).success,
    ).toBe(false);
  });

  it("rejects a missing pharmacy name or address", () => {
    expect(
      createPharmacySchema.safeParse({ ...valid, pharmacyName: " " }).success,
    ).toBe(false);
    expect(
      createPharmacySchema.safeParse({ ...valid, address: "abc" }).success,
    ).toBe(false);
  });
});

describe("password reset validation", () => {
  it("accepts a valid email for forgot-password", () => {
    expect(forgotPasswordSchema.safeParse({ email: "owner@pharmacy.com" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("accepts matching passwords of 8+ characters", () => {
    expect(
      resetPasswordSchema.safeParse({ password: "newsecret1", confirmPassword: "newsecret1" })
        .success,
    ).toBe(true);
  });

  it("rejects mismatched or short passwords", () => {
    expect(
      resetPasswordSchema.safeParse({ password: "newsecret1", confirmPassword: "other" })
        .success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ password: "short", confirmPassword: "short" }).success,
    ).toBe(false);
  });
});
