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

  it("contact page offers WhatsApp on the same business number", () => {
    const text = readFileSync(
      join(__dirname, "../../src/app/(public)/contact/page.tsx"),
      "utf8",
    );
    expect(text).toContain("https://wa.me/8801862685903");
    expect(text).toContain("WhatsApp");
    expect(text).toContain("01862685903");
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
