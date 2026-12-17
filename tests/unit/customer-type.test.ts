import { describe, expect, it } from "vitest";
import { customerTypeOf } from "@/lib/customers";
import { customerSchema } from "@/lib/validation/customers";

describe("customer type", () => {
  it("reads credit only when the column says credit", () => {
    expect(customerTypeOf({ customer_type: "credit" })).toBe("credit");
    expect(customerTypeOf({ customer_type: "regular" })).toBe("regular");
  });

  it("defaults to regular before migration 0048 (column absent)", () => {
    expect(customerTypeOf({})).toBe("regular");
    expect(customerTypeOf({ customer_type: null })).toBe("regular");
    expect(customerTypeOf({ customer_type: "anything" })).toBe("regular");
  });

  it("schema defaults to regular and rejects unknown types", () => {
    const parsed = customerSchema.parse({ name: "Rahim" });
    expect(parsed.customerType).toBe("regular");
    expect(
      customerSchema.parse({ name: "Rahim", customerType: "credit" })
        .customerType,
    ).toBe("credit");
    expect(
      customerSchema.safeParse({ name: "Rahim", customerType: "walkin" })
        .success,
    ).toBe(false);
  });
});

import {
  dueCustomerDetailsValid,
  isValidBdMobile,
  sameBdPhone,
} from "@/lib/customers";
import { dueCustomerSchema } from "@/lib/validation/customers";

describe("POS due customer details", () => {
  it("accepts BD mobiles in common written forms", () => {
    expect(isValidBdMobile("01862685903")).toBe(true);
    expect(isValidBdMobile("+8801862685903")).toBe(true);
    expect(isValidBdMobile("8801862685903")).toBe(true);
    expect(isValidBdMobile("01862-685 903")).toBe(true);
    expect(isValidBdMobile("12345")).toBe(false);
    expect(isValidBdMobile("02862685903")).toBe(false);
    expect(isValidBdMobile("")).toBe(false);
  });

  it("matches the same phone across formats for reuse", () => {
    expect(sameBdPhone("01862685903", "+8801862685903")).toBe(true);
    expect(sameBdPhone("01862 685903", "8801862685903")).toBe(true);
    expect(sameBdPhone("01862685903", "01762685903")).toBe(false);
    expect(sameBdPhone(null, "01862685903")).toBe(false);
  });

  it("requires name, valid phone and address for a due sale", () => {
    const good = {
      name: "Rahim",
      phone: "01862685903",
      address: "Titas, Cumilla",
    };
    expect(dueCustomerDetailsValid(good)).toBe(true);
    expect(dueCustomerDetailsValid({ ...good, name: " " })).toBe(false);
    expect(dueCustomerDetailsValid({ ...good, address: "" })).toBe(false);
    expect(dueCustomerDetailsValid({ ...good, phone: "123" })).toBe(false);
    expect(dueCustomerSchema.safeParse(good).success).toBe(true);
    expect(
      dueCustomerSchema.safeParse({ ...good, address: "" }).success,
    ).toBe(false);
  });
});
