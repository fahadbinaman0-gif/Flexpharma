import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeBdPhone, validateContact } from "@/lib/contact-validation";

const chat = readFileSync("src/components/landing/contact-chat.tsx", "utf8");
const action = readFileSync("src/lib/server/contact-actions.ts", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("contact name + 11-digit phone required (owner 2026-12-25)", () => {
  it("accepts a full valid message and normalises the phone", () => {
    expect(
      validateContact({ name: " Rahim ", phone: "01862 685903", message: "Demo chai" }),
    ).toEqual({ ok: true, name: "Rahim", phone: "01862685903", message: "Demo chai" });
    expect(normalizeBdPhone("+8801862685903")).toBe("01862685903");
    expect(normalizeBdPhone("8801862685903")).toBe("01862685903");
  });
  it("rejects missing name, wrong phone and short message", () => {
    expect(validateContact({ name: " ", phone: "01862685903", message: "hello" })).toEqual({
      ok: false, error: "nameInvalid",
    });
    for (const phone of ["", "0186268590", "018626859030", "12345678901", "abcdefghijk"]) {
      expect(validateContact({ name: "Rahim", phone, message: "hello" })).toEqual({
        ok: false, error: "phoneInvalid",
      });
    }
    expect(validateContact({ name: "Rahim", phone: "01862685903", message: "hi" })).toEqual({
      ok: false, error: "invalid",
    });
  });
  it("client and server both validate; placeholders no longer say optional", () => {
    expect(chat).toContain("validateContact");
    expect(action).toContain("validateContact");
    expect(dict).not.toContain("Your name (optional)");
    expect(dict).not.toContain("আপনার নাম (ঐচ্ছিক)");
    expect(dict).toContain("chatPhoneError");
  });
});
