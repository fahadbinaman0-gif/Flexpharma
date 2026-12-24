import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const chat = readFileSync("src/components/landing/contact-chat.tsx", "utf8");
const action = readFileSync("src/lib/server/contact-actions.ts", "utf8");
const menu = readFileSync("src/components/landing/mobile-menu.tsx", "utf8");
const layout = readFileSync("src/app/(public)/layout.tsx", "utf8");
const page = readFileSync("src/app/(public)/page.tsx", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("contact form + demo + mobile menu (owner 2026-12-23)", () => {
  it("message sends from the site to the owner inbox via Resend", () => {
    expect(action).toContain('"use server"');
    expect(action).toContain("Flexpharmabd@gmail.com");
    expect(action).toContain("api.resend.com/emails");
    expect(action).toContain("noreply@flexpharma.bond");
    expect(chat).toContain("sendContactMessage");
    expect(layout).toContain("<ContactChat />");
  });
  it("honeypot and rate limit guard spam; failure is honest", () => {
    expect(action).toContain("company");
    expect(action).toContain("rateLimited");
    expect(action).toContain('"sendFailed"');
    expect(chat).toContain("chatSuccessTitle");
  });
  it("WhatsApp is only a small secondary link", () => {
    expect(chat.match(/wa\.me/g)).toHaveLength(1);
    expect(page).not.toContain("wa.me/8801862685903?text=");
  });
  it("chat button sits above the sticky mobile CTA", () => {
    expect(chat).toContain("bottom-[5.75rem]");
    expect(chat).toContain("sm:bottom-6");
  });
  it("mobile menu has public links, login and trial", () => {
    for (const href of ["/#features", "/pricing", "/guide", "/faq", "/contact", "/login", "/register"]) {
      expect(menu).toContain(href);
    }
    expect(layout).toContain("<MobileMenu />");
    expect(page).toContain('id="features"');
  });
  it("hero demo opens the contact panel prefilled", () => {
    expect(page).toContain("OpenContactButton");
    expect(page).toContain("heroDemoMessage");
    expect(dict).toContain("Get a demo");
    expect(dict).toContain("ডেমো দেখুন");
  });
});
