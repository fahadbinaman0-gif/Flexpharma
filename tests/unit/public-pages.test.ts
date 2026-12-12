import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const proxy = readFileSync(
  join(__dirname, "../../src/proxy.ts"),
  "utf8",
);

// Phase 8 public pages: the landing page, pricing, contact, FAQ and the
// two legal drafts must be reachable without a session, and a signed-in
// visitor on "/" goes to the app instead of seeing the landing page.
const PUBLIC_PAGES = ["/", "/pricing", "/contact", "/faq", "/privacy", "/terms"];

describe("public pages (phase 8)", () => {
  it("lists every public page in the proxy allowlist", () => {
    for (const page of PUBLIC_PAGES) {
      expect(proxy).toContain(`"${page}"`);
    }
  });

  it("sends signed-in users from / to the dashboard", () => {
    expect(proxy).toContain('pathname === "/"');
    expect(proxy).toContain('new URL("/dashboard", request.url)');
  });

  it("has a page file for every public page", () => {
    for (const page of PUBLIC_PAGES) {
      const file =
        page === "/"
          ? join(__dirname, "../../src/app/(public)/page.tsx")
          : join(__dirname, `../../src/app/(public)${page}/page.tsx`);
      expect(existsSync(file)).toBe(true);
    }
  });

  it("marks the privacy and terms pages as drafts", () => {
    for (const page of ["/privacy", "/terms"]) {
      const text = readFileSync(
        join(__dirname, `../../src/app/(public)${page}/page.tsx`),
        "utf8",
      );
      expect(text).toMatch(/draft/i);
      expect(text).toMatch(/reviewed by a qualified professional/i);
    }
  });

  it("privacy page matches the Prescriptions module (live 2026-12-11)", () => {
    const text = readFileSync(
      join(__dirname, "../../src/app/(public)/privacy/page.tsx"),
      "utf8",
    );
    // The module stores prescription photos + patient name/phone
    // (Owner-switch controlled, private storage), so the page must
    // say so — and must never again claim the app does not store
    // prescriptions.
    expect(text).toContain("Prescriptions module");
    expect(text).toContain("private storage");
    expect(text).toContain("module switch");
    expect(text).not.toMatch(/not\s+designed to store them/);
  });

  it("contact page shows icon-only contact buttons (number and email hidden)", () => {
    const text = readFileSync(
      join(__dirname, "../../src/app/(public)/contact/page.tsx"),
      "utf8",
    );
    // The links still work — the address and the number live only
    // in them now (user, 2026-12-06: hide the numbers, icons only).
    expect(text).toContain("mailto:Flexpharmabd@gmail.com");
    expect(text).toContain("tel:+8801862685903");
    expect(text).toContain("https://wa.me/8801862685903");
    expect(text).toContain("WhatsappIcon");
    expect(text).toContain('aria-label="Email"');
    expect(text).toContain('aria-label="Phone"');
    expect(text).toContain('aria-label="WhatsApp"');
    // No visible number or email text, and no generic chat bubble.
    expect(text).not.toContain(">01862685903<");
    expect(text).not.toContain("MessageCircle");
  });

  it("claims no DGDA approval or Shariah certification anywhere", () => {
    for (const page of ["/", "/faq", "/privacy", "/terms"]) {
      const file =
        page === "/"
          ? join(__dirname, "../../src/app/(public)/page.tsx")
          : join(__dirname, `../../src/app/(public)${page}/page.tsx`);
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/DGDA approved|DGDA certified|Shariah certified/i);
    }
  });
});
