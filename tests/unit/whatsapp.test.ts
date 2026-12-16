import { describe, expect, it } from "vitest";
import { buildWhatsAppShareUrl, normalizeBdPhone } from "@/lib/whatsapp";

/**
 * WhatsApp share links (Feature: share an invoice via WhatsApp).
 * With a valid Bangladeshi customer number the link opens that
 * customer's chat directly (wa.me/880…?text=…); without one
 * (walk-in, missing or malformed) it falls back to the share
 * picker. The normaliser only accepts strings it can map to a
 * Bangladeshi mobile, so a mistyped number can never send an
 * invoice to a stranger.
 */
describe("buildWhatsAppShareUrl", () => {
  it("builds a wa.me share link with the text URL-encoded", () => {
    const url = buildWhatsAppShareUrl(
      "Invoice INV-1 from Test Pharmacy — Total ৳100.00. View the invoice: https://flexpharma.bond/i/abc",
    );
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(url).toContain(
      "Invoice%20INV-1%20from%20Test%20Pharmacy%20%E2%80%94%20Total%20%E0%A7%B3100.00",
    );
    expect(url).toContain(
      "https%3A%2F%2Fflexpharma.bond%2Fi%2Fabc",
    );
  });

  it("embeds no phone number when none is given", () => {
    const url = buildWhatsAppShareUrl("hello");
    expect(url).toBe("https://wa.me/?text=hello");
    expect(url).not.toMatch(/wa\.me\/\d/);
  });

  it("opens the customer's chat for a valid Bangladeshi number", () => {
    expect(buildWhatsAppShareUrl("hi", "01862685903")).toBe(
      "https://wa.me/8801862685903?text=hi",
    );
    expect(buildWhatsAppShareUrl("hi", "+880 1862-685903")).toBe(
      "https://wa.me/8801862685903?text=hi",
    );
  });

  it("falls back to the share picker for a malformed number", () => {
    expect(buildWhatsAppShareUrl("hi", "not a number")).toBe(
      "https://wa.me/?text=hi",
    );
    expect(buildWhatsAppShareUrl("hi", "12345")).toBe(
      "https://wa.me/?text=hi",
    );
  });
});

describe("normalizeBdPhone", () => {
  it("accepts 880…, 01… and 1… forms", () => {
    expect(normalizeBdPhone("8801862685903")).toBe("8801862685903");
    expect(normalizeBdPhone("01862685903")).toBe("8801862685903");
    expect(normalizeBdPhone("1862685903")).toBe("8801862685903");
  });

  it("strips spaces, dashes and a leading +", () => {
    expect(normalizeBdPhone("+880 1862-685903")).toBe("8801862685903");
    expect(normalizeBdPhone("01862 685 903")).toBe("8801862685903");
    expect(normalizeBdPhone("880-1862-685903")).toBe("8801862685903");
  });

  it("rejects empty, null and non-Bangladeshi numbers", () => {
    expect(normalizeBdPhone("")).toBeNull();
    expect(normalizeBdPhone(null)).toBeNull();
    expect(normalizeBdPhone(undefined)).toBeNull();
    expect(normalizeBdPhone("442071234567")).toBeNull();
    expect(normalizeBdPhone("0186268590")).toBeNull();
  });
});
