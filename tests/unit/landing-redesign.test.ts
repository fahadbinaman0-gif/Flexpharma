import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guards for the Saasify-style landing rebuild: the page must render
 * its prices from PLANS (never hardcoded), use only honest numbers
 * (no invented customers, retention or uptime), and keep the hero
 * receipt on the demo medicines' real selling prices.
 */
const landingPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/page.tsx"),
  "utf8",
);
const publicLayout = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/layout.tsx"),
  "utf8",
);

describe("Landing page redesign (Saasify style)", () => {
  it("renders in both languages from the dictionary", () => {
    expect(landingPage).toContain("getServerDictionary()");
    expect(landingPage).toContain("t.landing.heroTitleStart");
    expect(landingPage).toContain("t.landing.pricingTitle");
    expect(landingPage).toContain("t.landing.featuresTitle");
  });

  it("has the Saasify sections: dark hero, stats, pricing, features, trial, closing band", () => {
    expect(landingPage).toContain("rounded-[2rem] bg-brand-950");
    expect(landingPage).toContain("t.landing.statsTitle");
    expect(landingPage).toContain("t.landing.pricingTitle");
    expect(landingPage).toContain("t.landing.featuresTitle");
    expect(landingPage).toContain("t.landing.trialTitle");
    expect(landingPage).toContain("t.landing.ctaTitle");
  });

  it("prices come from PLANS, never hardcoded, and the Business price does not wrap", () => {
    expect(landingPage).toContain("PLAN_ORDER.map");
    expect(landingPage).toContain("PLANS[key]");
    expect(landingPage).not.toContain("499");
    expect(landingPage).not.toContain("1,499");
    expect(landingPage).not.toContain("2,499");
    // "from" is a small label above the price, not inline before it.
    expect(landingPage).toContain("t.landing.startingFrom");
    expect(landingPage).not.toContain("t.landing.from");
  });

  it("plan taglines come from the dictionary, not the English-only PLANS", () => {
    expect(landingPage).toContain("planTaglines[key]");
    expect(landingPage).toContain("t.landing.planTaglineStarter");
    expect(landingPage).toContain("t.landing.planTaglineBusiness");
    expect(landingPage).not.toContain("plan.tagline");
  });

  it("every pricing button is the same solid brand colour", () => {
    expect(landingPage).not.toContain('variant="secondary"');
    expect(landingPage).toContain("bg-brand-600 hover:bg-brand-500");
  });

  it("contains no invented marketing numbers", () => {
    expect(landingPage).not.toContain("10,000+");
    expect(landingPage).not.toContain("99.9%");
    expect(landingPage).not.toContain("Happy Customers");
    expect(landingPage).not.toContain("Active Customers");
  });

  it("hero receipt uses the demo medicines' real selling prices", () => {
    expect(landingPage).toContain('"Paracetamol 500", qty: 2, price: 30');
    expect(landingPage).toContain('"Amoxicillin 250", qty: 1, price: 100');
    expect(landingPage).toContain('"ORS Saline", qty: 3, price: 22');
  });

  it("stats say 14 days and 2 languages, not bare numbers", () => {
    expect(landingPage).toContain("t.landing.statTrialUnit");
    expect(landingPage).toContain("t.landing.statLanguagesUnit");
    expect(landingPage).toContain("stat.unit");
  });

  it("public header is a floating rounded bar with dictionary labels", () => {
    expect(publicLayout).toContain("rounded-full");
    expect(publicLayout).toContain("sticky top-3");
    expect(publicLayout).toContain("t.landing.navPricing");
    expect(publicLayout).toContain("export const instant = false");
    // Trial is the solid brand button everywhere (hero, pricing, header);
    // Log in is the quiet ghost button.
    expect(publicLayout).toContain("bg-brand-600 hover:bg-brand-500");
    expect(publicLayout).not.toContain('variant="secondary"');
  });

  it("header fits a 390px phone: compact on mobile, short wordmark always fits", () => {
    // The wordmark is just "Flexpharma" now (no " BD" suffix to hide).
    expect(publicLayout).toContain("Flexpharma");
    expect(publicLayout).not.toContain('"> BD</span>');
    expect(publicLayout).toContain("h-8 rounded-full px-3 text-xs");
    expect(publicLayout).toContain("gap-2 rounded-full");
  });
});
