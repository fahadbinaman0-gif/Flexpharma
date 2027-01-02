import { describe, expect, it } from "vitest";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * +88 on every displayed phone number (owner, 2026-12-31):
 * "Sob jaygar number-e +88 dao". Display only — stored values,
 * inputs and tel:/WhatsApp hrefs keep the raw number.
 */
describe("formatPhoneDisplay", () => {
  it("prefixes a stored 01… mobile with +88", () => {
    expect(formatPhoneDisplay("01862685903")).toBe("+88 01862685903");
    expect(formatPhoneDisplay(" 01862685903 ")).toBe("+88 01862685903");
  });

  it("never double-prefixes an already-prefixed number", () => {
    expect(formatPhoneDisplay("+88 01862685903")).toBe("+88 01862685903");
    expect(formatPhoneDisplay("+8801862685903")).toBe("+88 01862685903");
    expect(formatPhoneDisplay("8801862685903")).toBe("+88 01862685903");
  });

  it("leaves empty, invalid and short values as-is", () => {
    expect(formatPhoneDisplay("")).toBe("");
    expect(formatPhoneDisplay(null)).toBe("");
    expect(formatPhoneDisplay(undefined)).toBe("");
    expect(formatPhoneDisplay("12345")).toBe("12345");
    expect(formatPhoneDisplay("not a phone")).toBe("not a phone");
  });
});
