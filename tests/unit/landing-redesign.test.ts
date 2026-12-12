import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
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
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);
const trustSteps = readFileSync(
  path.resolve(__dirname, "../../src/components/landing/trust-steps.tsx"),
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

  it("every pricing button is the same brand gradient", () => {
    expect(landingPage).not.toContain('variant="secondary"');
    // The buttons used to be the same solid brand colour; the
    // digital look (2026-12-04) makes the primary a brand gradient
    // instead — the pricing buttons stay uniform with each other
    // and with the hero and final CTAs. Round 2 (2026-12-04, "aro
    // digital") deepens it to three stops with a glassy highlight.
    expect(landingPage).toContain(
      "bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800",
    );
    expect(landingPage).not.toContain("bg-brand-600 hover:bg-brand-500");
  });

  it("contains no invented marketing numbers", () => {
    expect(landingPage).not.toContain("10,000+");
    expect(landingPage).not.toContain("99.9%");
    expect(landingPage).not.toContain("Happy Customers");
    expect(landingPage).not.toContain("Active Customers");
  });

  it("hero receipt uses the demo medicines' real selling prices", () => {
    // Real MRPs, checked Dec 2026: Napa 500 ৳1.20/tablet,
    // Fimoxyl 250 ৳4.00/capsule, ORSaline-N ৳6.00/sachet,
    // Seclo 20 ৳6.00/capsule, Alatrol 10 ৳3.01/tablet.
    // 5 lines, quantities are full strips where a customer buys
    // them that way — total ৳222.10 (user, 2026-12-06: the old
    // ৳24.40 total was too small for a sample sale).
    expect(landingPage).toContain('"Paracetamol 500", qty: 10, price: 1.2');
    expect(landingPage).toContain('"Amoxicillin 250", qty: 15, price: 4');
    expect(landingPage).toContain('"ORS Saline", qty: 10, price: 6');
    expect(landingPage).toContain('"Omeprazole 20", qty: 10, price: 6');
    expect(landingPage).toContain('"Cetirizine 10", qty: 10, price: 3.01');
  });

  it("stats show the catalog count once and code-counted modules and plans", () => {
    // 51,695 lives in the stats band only — the hero preview tile
    // was removed (2026-12-05). The other two stats are counted from
    // the app's own lists, never hardcoded; the old 14-day and
    // 2-language stats are gone.
    expect(landingPage).toContain("t.landing.statMedicines");
    expect(landingPage).toContain("t.landing.statModules");
    expect(landingPage).toContain("t.landing.statPlans");
    expect(landingPage).toContain("TOGGLEABLE_MODULES.length");
    expect(landingPage).toContain("PLAN_ORDER.length");
    // Each stat card carries a small icon (user, 2026-12-06: the
    // plain number-only cards looked empty, esp. the 8 and 4).
    expect(landingPage).toContain("icon: Pill");
    expect(landingPage).toContain("icon: Tag");
    expect(landingPage).toContain("icon: LayoutGrid");
    expect(landingPage).toContain("icon: Layers");
    expect(landingPage).not.toContain("t.landing.statTrialUnit");
    expect(landingPage).not.toContain("t.landing.statLanguagesUnit");
    expect(landingPage).not.toContain("t.landing.receiptCatalog");
  });

  it("pricing note reads Early access pricing, not a proposals warning", () => {
    expect(dictionary).toContain("Early access pricing");
    expect(dictionary).toContain("আর্লি অ্যাক্সেস মূল্য");
    expect(dictionary).not.toContain("may change before launch");
    expect(landingPage).toContain("t.landing.pricingNote");
  });

  it("pricing and trial copy say mobile banking, never bKash or Nagad", () => {
    // User, 2026-12-07: the landing copy names no payment brand —
    // "mobile banking" instead. The Trust pricing card changed too
    // (user, 2026-12-07 23:34). The in-app payment form still names
    // bKash/Nagad (it is the real instruction), and the FAQ still
    // explains paying by bKash/Nagad from Settings.
    expect(dictionary).toContain(
      "When you're ready, pay by mobile banking — no interest, no late fees, no hidden charges.",
    );
    expect(dictionary).toContain(
      "When you're ready, pay by mobile banking — no interest, no hidden charges.",
    );
    expect(dictionary).toContain("মোবাইল ব্যাংকিংয়ে নিরাপদে পেমেন্ট করুন");
    expect(landingPage).toContain("t.landing.pricingSubtitle");
    expect(landingPage).toContain("t.landing.heroNote");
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

  it("hero shows a dashboard preview, not just a receipt", () => {
    // Browser-window mock with a URL pill, a mini sidebar from the
    // app's own nav labels, one stat tile with a real number, a
    // number-free sales chart, and the POS receipt. The catalog-count
    // tile was removed — the count lives in the stats band only.
    expect(landingPage).toContain("t.landing.heroEyebrow");
    expect(landingPage).toContain("flexpharma.bond");
    expect(landingPage).toContain("t.nav.dashboard");
    expect(landingPage).toContain("t.nav.pos");
    expect(landingPage).toContain("PLANS.starter.priceMonthly");
    expect(landingPage).toContain("t.landing.heroChartLabel");
    expect(landingPage).toContain("CHART_BARS");
  });

  it("hero photo banner: a real Bangladeshi pharmacy photo under the hero", () => {
    // Stock photo (user, 2026-12-05): Pexels, free license — a
    // pharmacist organizing medicines in a pharmacy in Natore,
    // Bangladesh, by Abdul Batin. Stored locally, never hotlinked.
    expect(
      existsSync(
        path.resolve(
          __dirname,
          "../../public/landing/pharmacy-hero.webp",
        ),
      ),
    ).toBe(true);
    expect(landingPage).toContain("/landing/pharmacy-hero.webp");
    expect(landingPage).toContain("t.landing.heroPhotoAlt");
    expect(dictionary).toContain("heroPhotoAlt:");
    // No credit line under the hero photo (user, 2026-12-05:
    // "credit chara diba") — Pexels photos need no attribution,
    // so the credit key is gone from the page and the dictionary.
    expect(landingPage).not.toContain("t.landing.heroPhotoCredit");
    expect(landingPage).not.toContain("heroPhotoCredit");
    expect(dictionary).not.toContain("heroPhotoCredit:");
    expect(dictionary).not.toContain("Abdul Batin / Pexels");
  });

  it("feature cards carry photo previews, one per card", () => {
    // Six cards: POS sales, inventory, expiry alerts, expenses,
    // reports, suppliers — each with a PHOTO preview (user,
    // 2026-12-05/06, his own photos, stored locally). The old CSS
    // previews (in-stock bars, expiring-soon pills, expense rows,
    // daily-sales chart, amount-due lines) are all gone, so the
    // page must not contain those keys anymore. Four more cards
    // joined 2026-12-11 (the day's shipped features: WhatsApp
    // invoice sharing, restock planner, shift cash reconciliation,
    // below-cost warning) with small CSS mocks of the real UI —
    // no photos exist for them, and the mocks carry no numbers.
    expect(landingPage).toContain("t.landing.featurePosTitle");
    expect(landingPage).toContain("t.landing.featureStockTitle");
    expect(landingPage).toContain("t.landing.featureExpiryTitle");
    expect(landingPage).toContain("t.landing.featureExpensesTitle");
    expect(landingPage).toContain("t.landing.featureReportsTitle");
    expect(landingPage).toContain("t.landing.featurePurchasesTitle");
    expect(landingPage).toContain("t.landing.featureWhatsappTitle");
    expect(landingPage).toContain("t.landing.featureRestockTitle");
    expect(landingPage).toContain("t.landing.featureShiftTitle");
    expect(landingPage).toContain("t.landing.featureBelowCostTitle");
    // The prescription card joined later the same day (the module
    // shipped 2026-12-11): 11 cards in the carousel now.
    expect(landingPage).toContain("t.landing.featurePrescriptionTitle");
    expect(dictionary).toContain('"WhatsApp invoice sharing"');
    expect(dictionary).toContain('"Restock planner"');
    expect(dictionary).toContain('"Shift cash reconciliation"');
    expect(dictionary).toContain('"Below-cost sale warning"');
    expect(dictionary).toContain("WhatsApp-এ ইনভয়েস পাঠানো");
    expect(dictionary).toContain("শিফটের ক্যাশ মেলানো");
    expect(dictionary).toContain(
      '"Prescription photos & refill reminders"',
    );
    expect(dictionary).toContain("প্রেসক্রিপশনের ছবি ও রিফিল রিমাইন্ডার");
    expect(landingPage).toContain("/landing/feature-pos.webp");
    expect(landingPage).toContain("/landing/feature-stock.webp");
    expect(landingPage).toContain("/landing/feature-expiry.webp");
    expect(landingPage).toContain("/landing/feature-expenses.webp");
    expect(landingPage).toContain("/landing/feature-reports.webp");
    expect(landingPage).toContain("/landing/feature-purchases.webp");
    expect(landingPage).not.toContain("t.landing.previewInStock");
    expect(landingPage).not.toContain("t.landing.previewLowStock");
    expect(landingPage).not.toContain("t.landing.previewExpiringSoon");
    expect(landingPage).not.toContain("t.landing.previewExpenseRent");
    expect(landingPage).not.toContain("t.landing.previewDailySales");
    expect(landingPage).not.toContain("t.landing.previewAmountDue");
    for (const file of [
      "feature-pos.webp",
      "feature-stock.webp",
      "feature-expiry.webp",
      "feature-expenses.webp",
      "feature-reports.webp",
      "feature-purchases.webp",
    ]) {
      expect(
        existsSync(path.resolve(__dirname, `../../public/landing/${file}`)),
      ).toBe(true);
    }
  });

  it("features and screenshots slide in a carousel, pricing stays a grid", () => {
    // Slider (user, 2026-12-05): the 6 feature cards + 3 screenshot
    // cards stacked into a very long page, so they slide one by one
    // from the right (swipe on phones, arrows + dots everywhere).
    // Pricing stays a 4-card grid — all plans must be visible at
    // once to compare. Trust stays a grid — its cards are short.
    const carousel = readFileSync(
      path.resolve(__dirname, "../../src/components/landing/carousel.tsx"),
      "utf8",
    );
    expect(carousel).toContain('"use client"');
    expect(carousel).toContain("snap-x");
    expect(carousel).toContain("scrollTo");
    expect(carousel).toContain("ChevronLeft");
    expect(carousel).toContain("ChevronRight");
    // The reachable range is MEASURED from the track's overflow, not
    // assumed from the item count (live check 2026-12-05: with only 3
    // screenshot cards at lg all three fit, so a Next that assumed 3
    // pages looked clickable and did nothing). Dots = reachable pages.
    expect(carousel).toContain("scrollWidth");
    expect(carousel).toContain("ResizeObserver");
    expect(carousel).toContain("maxIndex");
    expect(landingPage).toContain('from "@/components/landing/carousel"');
    expect(landingPage).toContain("<Carousel");
    expect(landingPage).toContain("t.landing.featuresTitle");
    expect(landingPage).toContain("t.landing.screenshotTitle");
    expect(landingPage).toContain("t.landing.carouselPrevious");
    expect(landingPage).toContain("t.landing.carouselNext");
    expect(landingPage).not.toContain("md:grid-cols-2");
    // The hidden testimonials section keeps its grid (placeholders
    // only, SHOW_TESTIMONIALS = false) — only features and
    // screenshots slide.
    expect(landingPage).toContain(
      '"mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"',
    );
    expect(dictionary).toContain("carouselPrevious:");
    expect(dictionary).toContain("carouselNext:");
  });

  it("pricing is plan cards at every width, with one includes strip", () => {
    // Redesign (user, 2026-12-05: "Pricing ta aro guchano o sundor
    // koro"): the 4-column comparison table is gone. His browser is
    // in Desktop mode, so the table showed even on his phone and
    // looked cramped — cards at every width fix his view too. One
    // card per plan (1 col phone, 2 cols sm, 4 cols lg), prices and
    // limits from PLANS, Professional featured; the 9 features are
    // the same in every plan, so they are listed once in the "what
    // you get" section near the top instead of a check-mark row
    // per plan.
    expect(landingPage).not.toContain("<table");
    expect(landingPage).not.toContain("overflow-x-auto");
    expect(landingPage).not.toContain("min-w-[600px]");
    expect(landingPage).not.toContain("sticky left-0");
    expect(landingPage).toContain(
      '"mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"',
    );
    expect(landingPage).toContain("t.landing.recommended");
    // Polished wording (user, 2026-12-05: "sundor English word use
    // koro") — no jargon ("POS & FEFO", "module control") and no
    // Bangla word ("baki") inside the English feature names.
    expect(dictionary).toContain('"Smart POS billing"');
    expect(dictionary).toContain('"Customers & dues"');
    expect(dictionary).toContain('"Staff roles & permissions"');
    expect(dictionary).not.toContain("POS & FEFO billing");
    expect(dictionary).not.toContain("Customers & baki");
    expect(dictionary).not.toContain("module control");
    // The public layout still clips sideways overflow, so a wide
    // child can never shrink the page on a phone again.
    expect(publicLayout).toContain('className="min-w-0 flex-1 pt-6"');
    expect(publicLayout).toContain("overflow-x-clip");
  });

  it("what you get sits near the top, above the features", () => {
    // Moved up (user, 2026-12-05: "uporer dike dew jeno user ra
    // prothomei dekhte pare ki ki pabe") — from under the pricing
    // cards to right after the hero photo, before the stats band
    // and the features carousel. The 9 features read as an even
    // 3-column grid of white cards, not a ragged centred wrap.
    const includesAt = landingPage.indexOf(
      "t.landing.includedInEveryPlan",
    );
    expect(includesAt).toBeGreaterThan(-1);
    expect(includesAt).toBeLessThan(
      landingPage.indexOf("t.landing.featuresTitle"),
    );
    expect(includesAt).toBeLessThan(
      landingPage.indexOf("t.landing.statsTitle"),
    );
    expect(landingPage).toContain("t.landing.includedInEveryPlanSub");
    expect(landingPage).toContain("t.landing.includedInEveryPlanCta");
    expect(landingPage).toContain("t.landing.pricingFeaturePos");
    expect(landingPage).toContain("t.landing.pricingFeatureRoles");
    // The 2026-12-11 features joined the includes list too: the
    // four card features as lines, plus the smaller three
    // (setup checklist, adjustment reasons, invoice total check).
    // Cost hiding lives in the Trust separate-data card instead.
    expect(landingPage).toContain("t.landing.pricingFeatureWhatsapp");
    expect(landingPage).toContain("t.landing.pricingFeatureRestock");
    expect(landingPage).toContain("t.landing.pricingFeatureShift");
    expect(landingPage).toContain("t.landing.pricingFeatureBelowCost");
    expect(landingPage).toContain("t.landing.pricingFeatureChecklist");
    expect(landingPage).toContain("t.landing.pricingFeatureAdjustment");
    expect(landingPage).toContain("t.landing.pricingFeatureInvoiceCheck");
    // Prescriptions joined the includes list with their card:
    // 17 lines in every plan now.
    expect(landingPage).toContain("t.landing.pricingFeaturePrescription");
    expect(dictionary).toContain("Staff never see your purchase cost.");
    expect(dictionary).toContain("কর্মীরা কখনো আপনার কেনা দাম দেখতে পায় না।");
    expect(landingPage).toContain(
      '"mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3 lg:grid-cols-3"',
    );
    expect(landingPage).toContain('href="#pricing"');
    expect(landingPage).toContain('id="pricing"');
    expect(dictionary).toContain("includedInEveryPlan:");
    expect(dictionary).toContain("includedInEveryPlanSub:");
    expect(dictionary).toContain("includedInEveryPlanCta:");
    expect(dictionary).toContain("no add-ons, no hidden charges");
  });

  it("trust section states only verified facts, with no backup claim", () => {
    expect(landingPage).toContain("t.landing.trustTitle");
    expect(landingPage).toContain("t.landing.trustSeparateTitle");
    expect(landingPage).toContain("t.landing.trustSigninTitle");
    expect(landingPage).toContain("t.landing.trustRolesTitle");
    expect(landingPage).toContain("t.landing.trustPricingTitle");
    // The pricing fact lives in the dictionary, not the page.
    expect(dictionary).toContain("no hidden charge");
    // The product runs on the free tier with no automated backups,
    // so the page must not mention backups at all.
    expect(landingPage.toLowerCase()).not.toContain("backup");
    expect(landingPage).not.toContain("99.9");
    expect(landingPage).not.toContain("certified");
    // The user asked (2026-12-05) for the hosting line to go: the
    // Trust section must not name the database or its region.
    expect(landingPage).not.toContain("PostgreSQL");
    expect(dictionary).not.toContain("trustHosting");
    // TechTwist infographic (user, 2026-12-06, sample photo),
    // rendered by <TrustSteps />: a rich brand-gradient panel with
    // white wave ribbons, a winding dotted S-path down the middle,
    // and white pill cards alternating left/right, each with a
    // glossy brand icon circle, a pointer triangle toward the path,
    // and a big STEP 01–04 label on the other side. Replaces the
    // glass design (v1–v4 never read as glass on his phone).
    expect(landingPage).toContain("<TrustSteps");
    expect(trustSteps).toContain("bg-gradient-to-br from-brand-800 via-brand-600 to-brand-900");
    expect(trustSteps).toContain("rounded-[1.75rem] bg-white");
    expect(trustSteps).toContain("bg-gradient-to-br from-brand-400 via-brand-600 to-brand-800");
    expect(trustSteps).toContain("rotate-45 bg-white");
    expect(trustSteps).toContain('String(index + 1).padStart(2, "0")');
    expect(trustSteps).toContain("STEP");
    expect(trustSteps).toContain('d="M 50 0 C 78 6, 22 19, 50 25 C 78 31, 22 44, 50 50 C 78 56, 22 69, 50 75 C 78 81, 22 94, 50 100"');
    expect(trustSteps).toContain("strokeDasharray");
    expect(trustSteps).toContain("flex-row-reverse");
    // Scroll animation (user, 2026-12-06 21:02): scrolling down
    // reveals the next step, the dotted line grows to join each
    // step to the next, and scrolling back up reverses it. The
    // observer must toggle both ways (not once), the line's
    // clip-path follows the revealed count, and reduced-motion
    // users see everything at once.
    expect(trustSteps).toContain("IntersectionObserver");
    expect(trustSteps).toContain("entry.isIntersecting");
    expect(trustSteps).toContain("clipPath");
    expect(trustSteps).toContain("trust-step");
    expect(trustSteps).toContain("prefers-reduced-motion");
    expect(trustSteps).toContain("translate-y-6 opacity-0");
    expect(trustSteps).toContain("translate-y-0 opacity-100");
  });

  it("screenshot section shows real app screenshots; testimonials stay hidden", () => {
    // Real screenshots (user, 2026-12-05/06): captured from the live
    // app — Dashboard, Inventory, the expiry report, POS, Reports
    // and Expenses — cropped to 16:10 and stored locally as WebP.
    // No placeholder badge any more. Purchases and Customers were
    // skipped (their pages are empty states: "No purchases yet" /
    // "No customers yet").
    for (const shot of [
      "dashboard",
      "stock",
      "expiry",
      "pos",
      "reports",
      "expenses",
    ]) {
      expect(
        existsSync(
          path.resolve(
            __dirname,
            `../../public/landing/screenshot-${shot}.webp`,
          ),
        ),
      ).toBe(true);
    }
    // Screenshots sit between Features and Pricing; testimonials sit
    // between Screenshots and Pricing but render nothing until real
    // customer quotes exist — no invented names or star ratings.
    expect(landingPage).toContain("t.landing.screenshotTitle");
    expect(landingPage).toContain("/landing/screenshot-dashboard.webp");
    expect(landingPage).toContain("/landing/screenshot-stock.webp");
    expect(landingPage).toContain("/landing/screenshot-expiry.webp");
    expect(landingPage).toContain("/landing/screenshot-pos.webp");
    expect(landingPage).toContain("/landing/screenshot-reports.webp");
    expect(landingPage).toContain("/landing/screenshot-expenses.webp");
    // Each screenshot now carries a one-line description of what the
    // screen shows (user, 2026-12-06: "aro information dew").
    expect(landingPage).toContain("t.landing.screenshotDashboardBody");
    expect(landingPage).toContain("t.landing.screenshotStockBody");
    expect(landingPage).toContain("t.landing.screenshotExpiryBody");
    expect(landingPage).toContain("t.landing.screenshotPosBody");
    expect(landingPage).toContain("t.landing.screenshotReportsBody");
    expect(landingPage).toContain("t.landing.screenshotExpensesBody");
    expect(dictionary).toContain("everything at a glance");
    expect(dictionary).toContain("the oldest batch sells first");
    expect(dictionary).toContain("so nothing is wasted");
    expect(dictionary).toContain("take payment");
    expect(dictionary).toContain("lowest stock right now");
    expect(dictionary).toContain("recorded once, never changed");
    // "Real interface" badge beside the section title (user, 2026-12-06).
    expect(landingPage).toContain("t.landing.screenshotRealInterfaceBadge");
    expect(dictionary).toContain("screenshotRealInterfaceBadge");
    expect(dictionary).toContain("Real interface");
    expect(landingPage).not.toContain("/landing/screenshot-dashboard.svg");
    expect(landingPage).not.toContain("/landing/screenshot-stock.svg");
    expect(landingPage).not.toContain("/landing/screenshot-expiry.svg");
    expect(landingPage).not.toContain("t.landing.screenshotPlaceholder");
    expect(dictionary).not.toContain("screenshotPlaceholder");
    expect(dictionary).not.toContain("placeholders are shown for now");
    expect(
      landingPage.indexOf("t.landing.featuresTitle"),
    ).toBeLessThan(landingPage.indexOf("t.landing.screenshotTitle"));
    expect(
      landingPage.indexOf("t.landing.screenshotTitle"),
    ).toBeLessThan(landingPage.indexOf("t.landing.pricingTitle"));
    expect(landingPage).toContain("const SHOW_TESTIMONIALS = false;");
    expect(landingPage).toContain("SHOW_TESTIMONIALS && (");
    expect(landingPage).toContain("t.landing.testimonialsTitle");
    expect(landingPage).toContain("t.landing.testimonialsSubtitle");
    expect(landingPage).not.toContain("★");
  });

  it("trial terms note explains the grace period, the lock and cancelling", () => {
    expect(landingPage).toContain("t.landing.trialTermsTitle");
    expect(landingPage).toContain("t.landing.trialTermsAfter");
    expect(landingPage).toContain("t.landing.trialTermsCancel");
    expect(dictionary).toContain("7 more days to pay");
    expect(dictionary).toContain("your data is never deleted");
    expect(dictionary).toContain("nothing is charged automatically");
  });

  it("footer links the real business call and WhatsApp number", () => {
    // 01862685903 is the business number (bKash/Nagad and contact
    // page too), in international format.
    expect(publicLayout).toContain("tel:+8801862685903");
    expect(publicLayout).toContain("+8801862685903");
    expect(publicLayout).toContain("https://wa.me/8801862685903");
    expect(publicLayout).toContain("t.landing.footerCall");
    expect(publicLayout).toContain("t.landing.footerWhatsApp");
    expect(publicLayout).not.toContain("XXXXXXXXXX");
    // Icon-only contact buttons (user, 2026-12-06): the number is
    // hidden — only the phone and WhatsApp icons show, and the
    // labels survive as aria-labels. The WhatsApp button carries
    // the real WhatsApp glyph, not the generic chat bubble.
    expect(publicLayout).toContain("aria-label={t.landing.footerCall}");
    expect(publicLayout).toContain("aria-label={t.landing.footerWhatsApp}");
    expect(publicLayout).toContain("WhatsappIcon");
    expect(publicLayout).toContain("#25D366");
    expect(publicLayout).not.toContain("footerCall} +8801862685903");
    expect(publicLayout).not.toContain("MessageCircle");
    // Reference-style footer (user, 2026-12-06): pale tinted band,
    // centred column, small-caps links, square icon buttons. The
    // band was deepened and the links put in one row on desktop on
    // 2026-12-11 — the pale band + vertical stack looked empty and
    // washed out on his laptop; phones keep the stacked links.
    expect(publicLayout).toContain("bg-brand-100/70");
    expect(publicLayout).toContain("sm:flex-row sm:gap-8");
    expect(publicLayout).toContain("tracking-[0.2em]");
    expect(publicLayout).toContain("items-center gap-6 text-center");
    // Facebook and Instagram icons are present but NOT linked yet —
    // the pages are not opened, so there is nothing to link to.
    expect(publicLayout).toContain("Facebook");
    expect(publicLayout).toContain("Instagram");
    expect(publicLayout).not.toContain("facebook.com");
    expect(publicLayout).not.toContain("instagram.com");
    // "Flexpharma — A Brand of FA Group", with FA Group linked to
    // the group site (user, 2026-12-06), now on TOP of the footer,
    // replacing the tagline line — the tagline stays on the hero
    // only. The bottom keeps just the copyright. (The tagline key
    // still lives in the HEADER under the logo, so the negative pin
    // is scoped to the footer section only.)
    expect(publicLayout).toContain("A Brand of");
    expect(publicLayout).toContain("https://fagroupco.com");
    expect(publicLayout).toContain("FA Group");
    const footer = publicLayout.slice(publicLayout.indexOf("<footer"));
    expect(footer).not.toContain("t.landing.brandTagline");
    // Copyright line at the very bottom of the footer (user, 2026-12-06).
    expect(publicLayout).toContain("t.landing.footerCopyright");
    expect(dictionary).toContain("footerCopyright");
    expect(dictionary).toContain("All rights reserved");
    expect(dictionary).toContain("সর্বস্বত্ব সংরক্ষিত");
  });

  it("mid-page trial band sits between the trial steps and the closing band", () => {
    expect(landingPage).toContain("t.landing.midCtaTitle");
    expect(
      landingPage.indexOf("t.landing.trialTitle"),
    ).toBeLessThan(landingPage.indexOf("t.landing.midCtaTitle"));
    expect(
      landingPage.indexOf("t.landing.midCtaTitle"),
    ).toBeLessThan(landingPage.indexOf("t.landing.ctaTitle"));
  });
});
