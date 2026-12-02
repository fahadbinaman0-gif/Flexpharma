import { describe, expect, it } from "vitest";
import { branchSchema } from "@/lib/validation/branches";

describe("Phase 12 branch validation", () => {
  it("accepts a name-only branch and a full branch", () => {
    expect(branchSchema.safeParse({ name: "Uttara", address: "", phone: "" }).success).toBe(
      true,
    );
    expect(
      branchSchema.safeParse({
        name: "Dhanmondi",
        address: "House 12, Road 5",
        phone: "01712345678",
      }).success,
    ).toBe(true);
  });

  it("trims the name and turns empty address/phone into null", () => {
    const parsed = branchSchema.safeParse({
      name: "  Mirpur  ",
      address: "",
      phone: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Mirpur");
      expect(parsed.data.address).toBeNull();
      expect(parsed.data.phone).toBeNull();
    }
  });

  it("rejects an empty name and a bad phone number", () => {
    expect(
      branchSchema.safeParse({ name: "", address: "", phone: "" }).success,
    ).toBe(false);
    expect(
      branchSchema.safeParse({ name: "  ", address: "", phone: "" }).success,
    ).toBe(false);
    expect(
      branchSchema.safeParse({ name: "Uttara", address: "", phone: "12345" })
        .success,
    ).toBe(false);
    expect(
      branchSchema.safeParse({ name: "Uttara", address: "", phone: "0171234567" })
        .success,
    ).toBe(false);
  });
});
