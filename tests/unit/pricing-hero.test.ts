import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/(public)/pricing/page.tsx", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("pricing hero compact gradient (owner 2026-12-23)", () => {
  it("short gradient hero: small title, no starting-from price panel, inline chips", () => {
    expect(page).toContain("text-[1.7rem]");
    expect(page).toContain("from-brand-700 via-brand-900 to-brand-950");
    // Owner 2026-12-23: "Starting from ৳499" removed from pricing hero
    // (Business card keeps its starting-from label below).
    const hero = page.slice(0, page.indexOf("Plan cards"));
    expect(hero).not.toContain("t.landing.startingFrom");
    expect(page).not.toContain("formatBDTNumber(prices.starter, locale)");
    expect(hero).toContain("t.landing.heroTrial");
    expect(page).toContain("t.landing.heroChipTrial");
    expect(page).toContain("t.landing.pricingPayNote");
  });

  it("short subtitle and chips EN+BN", () => {
    expect(dict).toContain("Full app in every plan");
    expect(dict).toContain("প্রতিটি প্ল্যানে পুরো অ্যাপ");
    expect(dict).toContain('pricingChipNoCard: "No card needed"');
    expect(dict).toContain('pricingChipNoCard: "কার্ড লাগবে না"');
  });
});

describe("business plan talk to us (owner 2026-12-23)", () => {
  it("opens contact panel prefilled, from-price kept", () => {
    expect(page).toContain("OpenContactButton");
    expect(page).toContain("t.landing.businessPlanMessage");
    expect(page).toContain("t.landing.talkToUs");
    expect(dict).toContain('talkToUs: "Talk to us"');
    expect(dict).toContain("আমাদের সাথে কথা বলুন");
  });
});

describe("staff label + why subtitle (owner 2026-12-23)", () => {
  it("plan limits say Staff accounts / কর্মীর অ্যাকাউন্ট, not Users", () => {
    expect(dict).toContain('pricingRowUsers: "Staff accounts"');
    expect(dict).toContain('pricingRowUsers: "কর্মীর অ্যাকাউন্ট"');
    expect(dict).toContain('usersLabel: "Staff accounts"');
    expect(dict).toContain('users: "staff accounts"');
    expect(dict).not.toContain('pricingRowUsers: "Users"');
    expect(dict).not.toContain('usersLabel: "Users"');
  });

  it("why subtitle beautiful EN+BN", () => {
    expect(dict).toContain("fast at the counter, clear in the accounts");
    expect(dict).toContain("কাউন্টারে দ্রুত, হিসাবে স্পষ্ট");
  });
});
