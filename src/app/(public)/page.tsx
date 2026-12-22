import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  Boxes,
  CalendarCheck,
  Check,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileImage,
  FileSpreadsheet,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  Pill,
  Receipt,
  ScanBarcode,
  Search,
  ShieldCheck,
  Tag,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { Carousel } from "@/components/landing/carousel";
import { Reveal } from "@/components/landing/reveal";
import { TrustSteps } from "@/components/landing/trust-steps";
import { getServerDictionary } from "@/lib/i18n/server";
import { getPublicCatalogCount } from "@/lib/server/catalog";
import { getPlanPrices } from "@/lib/server/plan-prices";
import { formatBDTNumber } from "@/lib/money";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import { PLANS, PLAN_ORDER } from "@/lib/subscriptions/plans";
import {
  pageMetadata,
  SITE_ALTERNATE_NAMES,
  SITE_DESCRIPTION,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    path: "/",
  }),
  title: { absolute: SITE_TITLE },
};

/**
 * Landing page (public), rebuilt in the Saasify style the user picked:
 * dark hero with a real dashboard preview, light stats band, feature
 * cards with small CSS previews, a pricing comparison table, a trust
 * section, trial steps, a mid-page trial band and a dark closing band
 * — all in Flexpharma green, not Saasify's purple.
 *
 * Honest content only: no invented customers, logos, retention or
 * uptime numbers, and no guarantee claims. The
 * hero receipt uses the demo medicines' real selling prices from the
 * seed (Paracetamol, Amoxicillin, ORS); the catalog count comes live
 * from public_catalog_count() (migration 0031) and plan prices and
 * limits come from the app's own PLANS data. The pricing note reads
 * "Monthly plans". Every preview is a CSS mock of the real
 * UI — charts carry no numbers, and stock and expiry previews use
 * qualitative labels only, never invented quantities or dates.
 */
/** The hero POS receipt — REAL selling prices, checked Dec 2026
    (user, 2026-12-06: the old 3-line receipt totalled only ৳24.40 —
    too small for a sample sale, so 2 more medicines were added and
    quantities raised to full strips where a customer would buy them):
    Paracetamol 500 = Napa 500 (Beximco) ৳1.20/tablet × 10 (1 strip),
    Amoxicillin 250 = Fimoxyl 250 (Synovia) ৳4.00/capsule × 15
    (1 full strip), ORS Saline = ORSaline-N (SMC) ৳6.00/sachet × 10,
    Omeprazole 20 = Seclo 20 (Square) ৳6.00/capsule × 10 (1 strip),
    Cetirizine 10 = Alatrol 10 (Square) ৳3.01/tablet × 10 (1 strip).
    Total ৳222.10. */
const RECEIPT_LINES = [
  { name: "Paracetamol 500", qty: 10, price: 1.2 },
  { name: "Amoxicillin 250", qty: 15, price: 4 },
  { name: "ORS Saline", qty: 10, price: 6 },
  { name: "Omeprazole 20", qty: 10, price: 6 },
  { name: "Cetirizine 10", qty: 10, price: 3.01 },
];

/** Decorative bar heights for the sales charts (percent, no numbers). */
const CHART_BARS = [42, 68, 55, 84, 60, 92, 74];

const GRADIENT_BUTTON =
  "rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 shadow-lg shadow-brand-900/30 ring-1 ring-inset ring-white/25 hover:shadow-xl";

export default async function LandingPage() {
  const [t, catalogCount, prices] = await Promise.all([
    getServerDictionary(),
    getPublicCatalogCount(),
    getPlanPrices(),
  ]);
  const catalogTotal = catalogCount.toLocaleString("en-US");
  const receiptTotal = RECEIPT_LINES.reduce(
    (sum, line) => sum + line.qty * line.price,
    0,
  );

  /** Plan taglines in the page language (PLANS.tagline is English-only). */
  const planTaglines = {
    starter: t.landing.planTaglineStarter,
    standard: t.landing.planTaglineStandard,
    professional: t.landing.planTaglineProfessional,
    business: t.landing.planTaglineBusiness,
  } as const;

  /** A limit of null means unlimited; otherwise the number with its unit. */
  const limitText = (
    limit: number | null,
    singular: string,
    plural: string,
  ) =>
    limit === null
      ? t.landing.unlimited
      : `${limit.toLocaleString("en-BD")} ${limit === 1 ? singular : plural}`;

  /** The POS receipt, shared by the hero dashboard preview and the POS feature card. */
  const receiptPreview = (
    <div className="rounded-xl border border-brand-100 bg-white p-4 dark:border-white/10 dark:bg-brand-950">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{t.landing.receiptTitle}</p>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
          {t.landing.receiptFefo}
        </span>
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {RECEIPT_LINES.map((line) => (
          <li
            key={line.name}
            className="flex items-center justify-between gap-3"
          >
            <span>
              {line.name}
              <span className="text-muted-foreground"> × {line.qty}</span>
            </span>
            <span className="font-medium">
              ৳{formatBDTNumber(line.qty * line.price)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm font-semibold">
        <span>{t.landing.receiptTotal}</span>
        <span>৳{formatBDTNumber(receiptTotal)}</span>
      </div>
    </div>
  );

  /** Small decorative sales chart — bars only, no numbers anywhere. */
  const salesChart = (
    <div className="flex h-20 items-end gap-1.5" aria-hidden="true">
      {CHART_BARS.map((height, index) => (
        <span
          key={index}
          style={{ height: `${height}%` }}
          className="flex-1 rounded-t bg-brand-500/70"
        />
      ))}
    </div>
  );

  /** Mini sidebar for the dashboard preview, using the app's own nav labels. */
  const previewNav = [
    { icon: LayoutDashboard, label: t.nav.dashboard, active: true },
    { icon: Receipt, label: t.nav.pos, active: false },
    { icon: Boxes, label: t.nav.inventory, active: false },
    { icon: Truck, label: t.nav.purchases, active: false },
    { icon: BarChart3, label: t.nav.reports, active: false },
  ];

  const features: {
    icon: ComponentType<{ className?: string }>;
    title: string;
    body: string;
    preview: ReactNode;
  }[] = [
    {
      icon: Receipt,
      title: t.landing.featurePosTitle,
      body: t.landing.featurePosBody,
      // Photo preview (user, 2026-12-06): the bright pharmacy
      // counter with monitor + shelves he sent, cropped to the
      // counter. (receiptPreview is still used by the hero.)
      preview: (
        <Image
          src="/landing/feature-pos.webp"
          alt=""
          width={736}
          height={339}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: Boxes,
      title: t.landing.featureStockTitle,
      body: t.landing.featureStockBody,
      // Photo preview (user, 2026-12-06): the colourful shelves
      // full of medicine boxes he sent.
      preview: (
        <Image
          src="/landing/feature-stock.webp"
          alt=""
          width={736}
          height={339}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: Clock,
      title: t.landing.featureExpiryTitle,
      body: t.landing.featureExpiryBody,
      // Photo preview (user, 2026-12-06): the magnifier over the
      // expiry date on a medicine box, cropped out of the poster
      // he sent (headline, logo, icons, website + phone removed).
      preview: (
        <Image
          src="/landing/feature-expiry.webp"
          alt=""
          width={736}
          height={320}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: Wallet,
      title: t.landing.featureExpensesTitle,
      body: t.landing.featureExpensesBody,
      // Photo preview (user, 2026-12-06): hands on a calculator
      // over expense sheets — no faces, but hands are visible;
      // no fully people-free expenses photo was in his batch.
      preview: (
        <Image
          src="/landing/feature-expenses.webp"
          alt=""
          width={735}
          height={339}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: BarChart3,
      title: t.landing.featureReportsTitle,
      body: t.landing.featureReportsBody,
      // Photo preview (user, 2026-12-05): the laptop-with-charts
      // photo he sent, cropped to the laptop + medicines slice.
      preview: (
        <Image
          src="/landing/feature-reports.webp"
          alt=""
          width={736}
          height={339}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: Truck,
      title: t.landing.featurePurchasesTitle,
      body: t.landing.featurePurchasesBody,
      // Photo preview (user, 2026-12-05): the mini cart full of
      // medicines he sent, cropped to the basket.
      preview: (
        <Image
          src="/landing/feature-purchases.webp"
          alt=""
          width={736}
          height={339}
          className="h-32 w-full rounded-lg object-cover"
        />
      ),
    },
    {
      icon: WhatsappIcon,
      title: t.landing.featureWhatsappTitle,
      body: t.landing.featureWhatsappBody,
      // CSS mock of the invoice page's share button (the four
      // cards added 2026-12-11 have no photos, so their previews
      // are small mocks of the real UI — qualitative only, no
      // invented numbers, same h-32 as the photo previews).
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="space-y-2">
            <span className="block h-2 w-3/4 rounded bg-brand-100" />
            <span className="block h-2 w-1/2 rounded bg-brand-100" />
            <span className="block h-2 w-2/3 rounded bg-brand-100" />
          </div>
          <span className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-[#25D366] px-4 py-2 text-sm font-medium text-white">
            <WhatsappIcon className="size-4" />
            {t.sales.shareWhatsApp}
          </span>
        </div>
      ),
    },
    {
      icon: ClipboardList,
      title: t.landing.featureRestockTitle,
      body: t.landing.featureRestockBody,
      // CSS mock of the restock planner's order rows.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-2.5 rounded-lg bg-white p-4 dark:bg-brand-950">
          {["w-2/3", "w-1/2", "w-3/5"].map((width) => (
            <div key={width} className="flex items-center gap-3">
              <span className="size-2 shrink-0 rounded-full bg-brand-500" />
              <span className={`h-2 ${width} rounded bg-brand-100`} />
              <span className="ml-auto h-6 w-10 shrink-0 rounded-md border border-brand-200" />
            </div>
          ))}
        </div>
      ),
    },
    {
      icon: Banknote,
      title: t.landing.featureShiftTitle,
      body: t.landing.featureShiftBody,
      // CSS mock of the POS shift panel's open-shift row.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center gap-2">
            <span className="h-9 flex-1 rounded-lg border border-brand-200" />
            <span className="inline-flex h-9 items-center rounded-lg bg-brand-600 px-3 text-sm font-medium text-white">
              {t.shifts.openShift}
            </span>
          </div>
          <div className="flex items-center gap-2 text-brand-700">
            <Check className="size-4 shrink-0" aria-hidden="true" />
            <span className="h-2 w-1/2 rounded bg-brand-100" />
          </div>
        </div>
      ),
    },
    {
      icon: AlertTriangle,
      title: t.landing.featureBelowCostTitle,
      body: t.landing.featureBelowCostBody,
      // CSS mock of the below-cost warning banner at the POS.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="text-sm font-medium">
              {t.pos.belowCostConfirmTitle}
            </span>
          </div>
          <div className="space-y-2">
            <span className="block h-2 w-3/5 rounded bg-brand-100" />
            <span className="block h-2 w-2/5 rounded bg-brand-100" />
          </div>
        </div>
      ),
    },
    {
      icon: FileImage,
      title: t.landing.featurePrescriptionTitle,
      body: t.landing.featurePrescriptionBody,
      // CSS mock of a saved prescription photo with its WhatsApp
      // refill-reminder button — qualitative only, no invented
      // patient names, phone numbers or figures.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center gap-3 rounded-lg border border-brand-200 p-3 dark:border-brand-800">
            <FileImage
              className="size-6 shrink-0 text-brand-600"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-2">
              <span className="block h-2 w-3/4 rounded bg-brand-100" />
              <span className="block h-2 w-1/2 rounded bg-brand-100" />
            </div>
          </div>
          <span className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-[#25D366] px-4 py-2 text-sm font-medium text-white">
            <WhatsappIcon className="size-4" />
            {t.prescriptions.whatsappReminder}
          </span>
        </div>
      ),
    },
    {
      icon: ScanBarcode,
      title: t.landing.featureBarcodeTitle,
      body: t.landing.featureBarcodeBody,
      // CSS mock of the camera scanner: barcode stripes inside a
      // scan frame with the real scan button label.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center justify-center gap-1 rounded-lg border-2 border-dashed border-brand-300 py-3 dark:border-brand-700">
            {["w-1", "w-0.5", "w-1.5", "w-0.5", "w-1", "w-2", "w-0.5", "w-1", "w-0.5", "w-1.5"].map(
              (width, index) => (
                <span
                  key={index}
                  className={`h-8 ${width} rounded-sm bg-brand-900 dark:bg-brand-100`}
                />
              ),
            )}
          </div>
          <span className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white">
            <ScanBarcode className="size-4" />
            {t.barcode.scan}
          </span>
        </div>
      ),
    },
    {
      icon: LayoutGrid,
      title: t.landing.featureShelvesTitle,
      body: t.landing.featureShelvesBody,
      // CSS mock of the shelf picker: shelf tiles with ticked rows.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-2.5 rounded-lg bg-white p-4 dark:bg-brand-950">
          {["w-2/3", "w-1/2", "w-3/5"].map((width) => (
            <div
              key={width}
              className="flex items-center gap-3 rounded-lg border border-brand-200 px-3 py-2 dark:border-brand-800"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded bg-brand-600 text-white">
                <Check className="size-3.5" aria-hidden="true" />
              </span>
              <span className={`h-2 ${width} rounded bg-brand-100`} />
            </div>
          ))}
        </div>
      ),
    },
    {
      icon: ClipboardCheck,
      title: t.landing.featureStockTakeTitle,
      body: t.landing.featureStockTakeBody,
      // CSS mock of the stock-take counting rows.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-2.5 rounded-lg bg-white p-4 dark:bg-brand-950">
          {["w-3/5", "w-2/3", "w-1/2"].map((width) => (
            <div key={width} className="flex items-center gap-3">
              <ClipboardCheck
                className="size-4 shrink-0 text-brand-600"
                aria-hidden="true"
              />
              <span className={`h-2 ${width} rounded bg-brand-100`} />
              <span className="ml-auto h-6 w-10 shrink-0 rounded-md border border-brand-200" />
            </div>
          ))}
        </div>
      ),
    },
    {
      icon: FileSpreadsheet,
      title: t.landing.featureExcelTitle,
      body: t.landing.featureExcelBody,
      // CSS mock of the import preview table.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-2 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center gap-2 text-brand-700">
            <FileSpreadsheet className="size-5 shrink-0" aria-hidden="true" />
            <span className="h-2 w-1/3 rounded bg-brand-200" />
          </div>
          {["w-full", "w-5/6", "w-4/6"].map((width) => (
            <span
              key={width}
              className={`block h-2 ${width} rounded bg-brand-100`}
            />
          ))}
        </div>
      ),
    },
    {
      icon: Search,
      title: t.landing.featureSearchTitle,
      body: t.landing.featureSearchBody,
      // CSS mock of the Ctrl+K search box with grouped results.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center gap-2 rounded-lg border border-brand-200 px-3 py-2 dark:border-brand-800">
            <Search className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="h-2 w-1/2 rounded bg-brand-100" />
            <span className="ml-auto rounded border border-brand-200 px-1.5 py-0.5 text-[10px] font-medium text-brand-700">
              Ctrl+K
            </span>
          </div>
          <div className="space-y-2">
            <span className="block h-2 w-3/5 rounded bg-brand-100" />
            <span className="block h-2 w-2/5 rounded bg-brand-100" />
          </div>
        </div>
      ),
    },
    {
      icon: CalendarCheck,
      title: t.landing.featureAppointmentsTitle,
      body: t.landing.featureAppointmentsBody,
      // CSS mock of today's appointment rows with the WhatsApp
      // reminder button.
      preview: (
        <div className="flex h-32 flex-col justify-center gap-3 rounded-lg bg-white p-4 dark:bg-brand-950">
          <div className="flex items-center gap-3 rounded-lg border border-brand-200 p-3 dark:border-brand-800">
            <CalendarCheck
              className="size-6 shrink-0 text-brand-600"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-2">
              <span className="block h-2 w-3/4 rounded bg-brand-100" />
              <span className="block h-2 w-1/2 rounded bg-brand-100" />
            </div>
          </div>
          <span className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-[#25D366] px-4 py-2 text-sm font-medium text-white">
            <WhatsappIcon className="size-4" />
            {t.prescriptions.whatsappReminder}
          </span>
        </div>
      ),
    },
  ];

  const stats = [
    {
      icon: Pill,
      value: catalogTotal,
      unit: null,
      label: t.landing.statMedicines,
    },
    {
      icon: Tag,
      value: `৳${formatBDTNumber(prices.starter)}`,
      unit: null,
      label: t.landing.statPrice,
    },
    {
      // Counted from the app's own module list, never hardcoded.
      icon: LayoutGrid,
      value: String(TOGGLEABLE_MODULES.length),
      unit: null,
      label: t.landing.statModules,
    },
    {
      // Counted from the app's own plan list, never hardcoded.
      icon: Layers,
      value: String(PLAN_ORDER.length),
      unit: null,
      label: t.landing.statPlans,
    },
  ];

  const trialSteps = [
    { title: t.landing.trialStep1Title, body: t.landing.trialStep1Body },
    { title: t.landing.trialStep2Title, body: t.landing.trialStep2Body },
    { title: t.landing.trialStep3Title, body: t.landing.trialStep3Body },
  ];

  const trustItems = [
    {
      title: t.landing.trustSeparateTitle,
      body: t.landing.trustSeparateBody,
      icon: <ShieldCheck className="size-7" aria-hidden="true" />,
    },
    {
      title: t.landing.trustSigninTitle,
      body: t.landing.trustSigninBody,
      icon: <Lock className="size-7" aria-hidden="true" />,
    },
    {
      title: t.landing.trustRolesTitle,
      body: t.landing.trustRolesBody,
      icon: <Users className="size-7" aria-hidden="true" />,
    },
    {
      title: t.landing.trustPricingTitle,
      body: t.landing.trustPricingBody,
      icon: <Wallet className="size-7" aria-hidden="true" />,
    },
  ];

  /** Hook features in every plan (owner trim 2026-12-21: 24 → 10
      strongest only; the rest still live in the feature cards). */
  const includedFeatures = [
    t.landing.pricingFeaturePos,
    t.landing.pricingFeatureCatalog,
    t.landing.pricingFeatureExpiry,
    t.landing.pricingFeatureCustomers,
    t.landing.pricingFeatureWhatsapp,
    t.landing.pricingFeatureReports,
    t.landing.pricingFeatureRoles,
    t.landing.pricingFeatureBarcode,
    t.landing.pricingFeatureOffline,
    t.landing.pricingFeatureLanguages,
  ];

  /** Consistent section heading: small eyebrow pill, title, subtitle. */
  const sectionHeading = (eyebrow: string, title: ReactNode, subtitle?: string) => (
    <div className="text-center">
      <p className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 dark:border-brand-800 dark:bg-brand-950 dark:text-brand-200">
        {eyebrow}
      </p>
      <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {subtitle ? (
        <p className="mx-auto mt-3 max-w-2xl leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      ) : null}
    </div>
  );

  const faqs = [
    { q: t.landing.faqQ0, a: t.landing.faqA0 },
    { q: t.landing.faqQ1, a: t.landing.faqA1 },
    { q: t.landing.faqQ2, a: t.landing.faqA2 },
    { q: t.landing.faqQ3, a: t.landing.faqA3 },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 sm:px-6 sm:pb-16">
      {/* Structured data (SEO, user 2026-12-10): what Flexpharma is,
          in Google's own format. The offer price comes from PLANS,
          never hardcoded (the landing test forbids literal prices):
          it is the cheapest plan's monthly price. No social links —
          the Facebook/Instagram pages are not opened yet, so there
          is nothing true to list. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Organization",
                "@id": `${SITE_URL}/#organization`,
                name: "Flexpharma",
                alternateName: SITE_ALTERNATE_NAMES,
                url: SITE_URL,
                logo: `${SITE_URL}/flexpharma-mark.png`,
                email: "Flexpharmabd@gmail.com",
                telephone: "+8801862685903",
                founder: {
                  "@type": "Person",
                  name: "Fahad Bin Aman",
                  url: "https://www.mdfahad.cyou/",
                },
                areaServed: "BD",
              },
              {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                name: "Flexpharma",
                alternateName: SITE_ALTERNATE_NAMES,
                url: SITE_URL,
                inLanguage: ["en-BD", "bn-BD"],
                publisher: { "@id": `${SITE_URL}/#organization` },
              },
              {
                "@type": "SoftwareApplication",
                name: "Flexpharma",
                alternateName: SITE_ALTERNATE_NAMES,
                url: SITE_URL,
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                inLanguage: ["en-BD", "bn-BD"],
                description: SITE_DESCRIPTION,
                featureList: [
                  "Strip and piece POS sales",
                  "Batch stock and expiry alerts",
                  "Customer dues and WhatsApp invoices",
                  "Purchases, suppliers and reports",
                  "Staff roles and email invites",
                  "Bangla and English",
                ],
                offers: {
                  "@type": "Offer",
                  price: String(
                    Math.min(...PLAN_ORDER.map((code) => prices[code])),
                  ),
                  priceCurrency: "BDT",
                },
              },
              {
                "@type": "FAQPage",
                mainEntity: faqs.map((item) => ({
                  "@type": "Question",
                  name: item.q,
                  acceptedAnswer: { "@type": "Answer", text: item.a },
                })),
              },
            ],
          }).replace(/</g, "\\u003c"),
        }}
      />
      {/* Hero — dark panel, headline left, dashboard preview right. */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-950 via-brand-900 to-brand-950 px-5 py-10 text-white shadow-2xl shadow-brand-950/25 ring-1 ring-brand-900/40 sm:px-10 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand-500/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 size-72 rounded-full bg-brand-400/20 blur-3xl"
        />
        <div className="relative grid items-center gap-10 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white/85">
              {t.landing.heroEyebrow}
            </p>
            <h1 className="mt-5 text-balance text-[2rem] font-bold leading-[1.12] tracking-tight sm:text-5xl">
              {t.landing.heroTitleStart}{" "}
              <span className="text-brand-300">
                {t.landing.heroTitleHighlight}
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
              {t.landing.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                size="lg"
                asChild
                className={`px-6 ${GRADIENT_BUTTON}`}
              >
                <Link href="/register">
                  {t.landing.heroTrial}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="rounded-full border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/pricing">{t.landing.heroPricing}</Link>
              </Button>
            </div>
            <p className="mt-5 text-sm leading-relaxed text-white/60">{t.landing.heroNote}</p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {[t.landing.heroChipStrip, t.landing.heroChipLanguages, t.landing.heroChipTrial].map(
                (chip) => (
                  <li
                    key={chip}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white/85"
                  >
                    <Check className="size-3.5 text-brand-300" aria-hidden="true" />
                    {chip}
                  </li>
                ),
              )}
            </ul>
          </div>

          {/* Dashboard preview — a browser-window mock of the real app:
              mini sidebar, two stat tiles with real numbers, a sales
              chart with no numbers, and the POS receipt. */}
          <div className="relative min-w-0">
            <div className="overflow-hidden rounded-2xl bg-white text-foreground shadow-2xl ring-1 ring-white/20 dark:bg-brand-950">
              <div className="flex items-center gap-2 border-b border-brand-100 px-4 py-2.5 dark:border-white/10">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full bg-red-400"
                />
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full bg-amber-400"
                />
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full bg-emerald-400"
                />
                <span className="min-w-0 flex-1 truncate rounded-full bg-brand-50 px-3 py-1 text-center text-xs text-muted-foreground">
                  flexpharma.bond
                </span>
              </div>
              <div className="flex flex-col gap-4 p-4 sm:flex-row">
                <nav
                  aria-hidden="true"
                  className="flex flex-row flex-wrap gap-1 sm:w-32 sm:shrink-0 sm:flex-col sm:flex-nowrap sm:border-r sm:border-brand-100 sm:pr-3 dark:sm:border-white/10"
                >
                  {previewNav.map((item) => {
                    const Icon = item.icon;
                    return (
                      <span
                        key={item.label}
                        className={
                          item.active
                            ? "flex items-center gap-2 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-700"
                            : "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground"
                        }
                      >
                        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                        {item.label}
                      </span>
                    );
                  })}
                </nav>
                <div className="min-w-0 flex-1 space-y-4">
                  {/* One tile only: the catalog count lives in the stats
                      band below, so the hero shows it just once. */}
                  <div className="min-w-0 rounded-xl border border-brand-100 bg-brand-50/60 p-3 dark:border-white/10">
                    <p className="truncate text-xl font-bold text-brand-700">
                      ৳{formatBDTNumber(prices.starter)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t.landing.statPrice}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium">
                      {t.landing.heroChartLabel}
                    </p>
                    <div className="mt-2">{salesChart}</div>
                  </div>
                  {receiptPreview}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hero photo — a bright modern pharmacy interior with full
          shelves, a round counter and a glowing green cross sign
          (the 3rd of the 3 photos the user sent 2026-12-05; the
          1st had mostly empty shelves, the 2nd has a pharmacist in
          it — against his no-people rule). The user's file was
          736×589, cropped to 3:2 and upscaled to 1125×750 WebP,
          stored locally in public/landing. No people in the frame,
          no credit line. */}
      <figure className="mt-8">
        <Image
          src="/landing/pharmacy-hero.webp"
          alt={t.landing.heroPhotoAlt}
          width={1125}
          height={750}
          className="h-56 w-full rounded-[2rem] object-cover shadow-xl shadow-brand-950/15 ring-1 ring-brand-100 sm:h-80 lg:h-96 dark:ring-white/10"
        />
      </figure>

      {/* What you get — the features in every plan (user, 2026-12-05:
          moved up from under the pricing cards so visitors see first
          what the platform includes). A tinted band with a 3-column
          grid of white cards, so the list reads evenly instead of a
          ragged centred wrap. */}
      <Reveal>
      <section className="mt-8 rounded-[2rem] border border-brand-100 bg-gradient-to-b from-brand-50/90 to-brand-50/40 px-5 py-10 sm:px-10 dark:border-white/10 dark:from-white/[0.05] dark:to-transparent">
        {sectionHeading(t.landing.eyebrowIncluded, t.landing.includedInEveryPlan, t.landing.includedInEveryPlanSub)}
        <ul className="mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3 lg:grid-cols-5">
          {includedFeatures.map((label) => (
            <li
              key={label}
              className="flex min-w-0 items-center gap-2.5 rounded-xl border border-brand-100 bg-white p-3 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lg sm:gap-3 sm:p-4 dark:border-white/10 dark:bg-brand-950"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm sm:size-8">
                <Check
                  className="size-3.5 shrink-0 sm:size-4"
                  aria-hidden="true"
                />
              </span>
              <span className="text-[13px] font-medium sm:text-sm">{label}</span>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-center">
          <Link
            href="#pricing"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
          >
            {t.landing.includedInEveryPlanCta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </p>
      </section>
      </Reveal>

      {/* Stats band — real numbers only. */}
      <Reveal>
      <section className="mt-6 rounded-[2rem] border border-brand-100 bg-white px-5 py-10 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.18)] sm:px-10 sm:py-12 dark:border-white/10 dark:bg-brand-950">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div>
            <p className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 dark:border-brand-800 dark:bg-brand-950 dark:text-brand-200">
              {t.landing.eyebrowStats}
            </p>
            <h2 className="mt-4 text-balance text-2xl font-bold tracking-tight sm:text-3xl">
              {t.landing.statsTitle}
            </h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              {t.landing.statsSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="min-w-0 rounded-2xl border border-brand-100 bg-gradient-to-b from-brand-50/80 to-white p-4 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-0.5 hover:shadow-lg sm:p-5 dark:border-white/10 dark:from-white/[0.05] dark:to-brand-950"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 break-words text-[1.35rem] font-bold tracking-tight text-brand-700 sm:text-3xl dark:text-brand-200">
                    {stat.value}
                    {stat.unit ? (
                      <span className="ml-1.5 text-base font-semibold sm:text-lg">
                        {stat.unit}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {stat.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      </Reveal>

      {/* Features — one card per feature: the first six carry photo
          previews (user, 2026-12-05/06, his own photos); the rest
          carry small CSS mocks of the real UI. Six more cards
          (barcode scan, shelves, stock take, Excel import, global
          search, appointments) joined 2026-12-14 — 17 in total. */}
      <Reveal>
      <section className="mt-16 sm:mt-20">
        {sectionHeading(t.landing.eyebrowFeatures, t.landing.featuresTitle, t.landing.featuresSubtitle)}
        <Carousel
          label={t.landing.featuresTitle}
          prevLabel={t.landing.carouselPrevious}
          nextLabel={t.landing.carouselNext}
        >
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="group flex h-full flex-col rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-1 hover:border-brand-200 hover:shadow-xl dark:border-white/10 dark:bg-brand-950"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-4 font-semibold">{item.title}</p>
                <p className="mb-4 mt-1 text-sm leading-relaxed text-muted-foreground">
                  {item.body}
                </p>
                <div
                  aria-hidden="true"
                  className="mt-auto rounded-xl border border-brand-100 bg-brand-50/50 p-3 dark:border-white/10"
                >
                  {item.preview}
                </div>
              </div>
            );
          })}
        </Carousel>
      </section>
      </Reveal>

      {/* Screenshots — 4 strongest real screens only (owner trim
          2026-12-21: 6 → 4): Dashboard, POS, Stock, Expiry. */}
      <Reveal>
      <section className="mt-16 sm:mt-20">
        {sectionHeading(
          t.landing.eyebrowScreenshots,
          <span className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {t.landing.screenshotTitle}
            <span className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-brand-800 dark:bg-brand-950 dark:text-brand-200">
              <Check className="h-3 w-3" />
              {t.landing.screenshotRealInterfaceBadge}
            </span>
          </span>,
          t.landing.screenshotSubtitle,
        )}
        <Carousel
          label={t.landing.screenshotTitle}
          prevLabel={t.landing.carouselPrevious}
          nextLabel={t.landing.carouselNext}
        >
          {[
            {
              src: "/landing/screenshot-dashboard.webp",
              alt: t.landing.screenshotDashboard,
              body: t.landing.screenshotDashboardBody,
            },
            {
              src: "/landing/screenshot-pos.webp",
              alt: t.landing.screenshotPos,
              body: t.landing.screenshotPosBody,
            },
            {
              src: "/landing/screenshot-stock.webp",
              alt: t.landing.screenshotStock,
              body: t.landing.screenshotStockBody,
            },
            {
              src: "/landing/screenshot-expiry.webp",
              alt: t.landing.screenshotExpiry,
              body: t.landing.screenshotExpiryBody,
            },
          ].map((shot) => (
            <figure
              key={shot.src}
              className="group h-full overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-brand-950"
            >
              <Image
                src={shot.src}
                alt={shot.alt}
                width={800}
                height={500}
                className="h-auto w-full"
              />
              <figcaption className="border-t border-brand-50 px-4 py-3.5 text-center dark:border-white/10">
                <span className="block text-sm font-medium">{shot.alt}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {shot.body}
                </span>
              </figcaption>
            </figure>
          ))}
        </Carousel>
      </section>
      </Reveal>

      {/* Pricing — plan cards at every width (user, 2026-12-05: the
          comparison table looked cramped on his phone, and his
          browser is in Desktop mode, so the table showed even on
          the phone). The features are the same in every plan, so
          they are listed once in the "what you get" section near
          the top instead of a check-mark row per plan. Prices and
          limits from PLANS, Professional featured. */}
      <Reveal>
      <section id="pricing" className="mt-16 scroll-mt-24 sm:mt-20">
        {sectionHeading(t.landing.eyebrowPricing, t.landing.pricingTitle, t.landing.pricingSubtitle)}
        <p className="mt-4 text-center">
          <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-200">
            {t.landing.pricingNote}
          </span>
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLAN_ORDER.map((key) => {
            const plan = PLANS[key];
            const featured = key === "professional";
            return (
              <div
                key={key}
                className={
                  featured
                    ? "relative flex flex-col rounded-3xl bg-gradient-to-b from-brand-900 to-brand-950 p-6 text-white shadow-2xl shadow-brand-950/30 ring-1 ring-brand-700/50 lg:-translate-y-2"
                    : "flex flex-col rounded-3xl border border-brand-100 bg-white p-6 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-1 hover:border-brand-200 hover:shadow-xl dark:border-white/10 dark:bg-brand-950"
                }
              >
                {featured ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-b from-brand-500 to-brand-700 px-3 py-1 text-xs font-semibold text-white shadow-md">
                    {t.landing.recommended}
                  </span>
                ) : null}
                <p className="font-semibold">{plan.name}</p>
                <p
                  className={
                    featured
                      ? "mt-1 text-sm text-white/70"
                      : "mt-1 text-sm text-muted-foreground"
                  }
                >
                  {planTaglines[key]}
                </p>
                {plan.priceNote ? (
                  <p
                    className={
                      featured
                        ? "mt-4 text-xs font-medium uppercase tracking-wide text-white/60"
                        : "mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground"
                    }
                  >
                    {t.landing.startingFrom}
                  </p>
                ) : null}
                <p
                  className={
                    plan.priceNote
                      ? "text-4xl font-bold tracking-tight"
                      : "mt-4 text-4xl font-bold tracking-tight"
                  }
                >
                  ৳{formatBDTNumber(prices[key])}
                  <span
                    className={
                      featured
                        ? "text-base font-normal text-white/70"
                        : "text-base font-normal text-muted-foreground"
                    }
                  >
                    {t.landing.perMonth}
                  </span>
                </p>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400"
                      aria-hidden="true"
                    />
                    <span>
                      {limitText(
                        plan.maxUsers,
                        t.landing.user,
                        t.landing.users,
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400"
                      aria-hidden="true"
                    />
                    <span>
                      {limitText(
                        plan.maxMedicines,
                        t.landing.medicine,
                        t.landing.medicines,
                      )}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-400"
                      aria-hidden="true"
                    />
                    <span>
                      {limitText(
                        plan.maxBranches,
                        t.landing.branch,
                        t.landing.branches,
                      )}
                    </span>
                  </li>
                </ul>
                <Button asChild className={`mt-6 w-full ${GRADIENT_BUTTON}`}>
                  <Link href="/register">{t.landing.heroTrial}</Link>
                </Button>
              </div>
            );
          })}
        </div>
      </section>
      </Reveal>

      {/* Trust & security — only verified facts: separate data, secure
          sign-in, role-based access, clear pricing. Styled like the
          TechTwist infographic the user sent (2026-12-06), rendered
          by <TrustSteps />: a rich brand-gradient panel with flowing
          white wave ribbons, a winding dotted S-path, and white pill
          cards alternating left/right, each with a glossy brand icon
          circle, a pointer triangle toward the path, and a big STEP
          01–04 label. Scroll animation (user, 2026-12-06 21:02):
          steps reveal one by one as you scroll down, the dotted line
          grows to join them, and scrolling back up reverses it. */}
      <TrustSteps
        title={t.landing.trustTitle}
        subtitle={t.landing.trustSubtitle}
        items={trustItems}
      />

      {/* How the trial works. */}
      <Reveal>
      <section className="mt-16 sm:mt-20">
        {sectionHeading(t.landing.eyebrowTrial, t.landing.trialTitle)}
        <ol className="relative mt-8 grid gap-4 sm:grid-cols-3">
          {trialSteps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-brand-950"
            >
              <p className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-sm font-bold text-white shadow-md shadow-brand-600/25">
                {index + 1}
              </p>
              <p className="mt-4 font-semibold">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-4 rounded-2xl border border-brand-100 bg-gradient-to-b from-brand-50/80 to-white p-5 sm:p-6 dark:border-white/10 dark:from-white/[0.05] dark:to-brand-950">
          <p className="font-semibold">{t.landing.trialTermsTitle}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t.landing.trialTermsAfter}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {t.landing.trialTermsCancel}
          </p>
        </div>
      </section>
      </Reveal>

      {/* FAQ preview — short answers, full page linked. */}
      <Reveal>
      <section className="mt-16 sm:mt-20">
        {sectionHeading(t.landing.navFaq, t.landing.faqTitle, t.landing.faqSubtitle)}
        <div className="mx-auto mt-8 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {faqs.map((item) => (
            <article
              key={item.q}
              className="rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-brand-950"
            >
              <h3 className="font-semibold leading-snug">{item.q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {item.a}
              </p>
            </article>
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link
            href="/faq"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-200"
          >
            {t.landing.faqCta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </p>
      </section>
      </Reveal>

      {/* Mid-page trial band. */}
      <Reveal>
      <section className="relative mt-16 overflow-hidden rounded-[2rem] border border-brand-100 bg-gradient-to-b from-brand-50 to-white px-5 py-12 text-center sm:mt-20 sm:px-10 dark:border-white/10 dark:from-white/[0.05] dark:to-brand-950">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t.landing.midCtaTitle}
        </h2>
        <Button
          size="lg"
          asChild
          className={`mt-7 px-8 ${GRADIENT_BUTTON}`}
        >
          <Link href="/register">
            {t.landing.heroTrial}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </section>
      </Reveal>

      {/* Closing band. */}
      <Reveal>
      <section className="relative mt-8 overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-950 via-brand-900 to-brand-950 px-5 py-12 text-center text-white shadow-2xl shadow-brand-950/25 ring-1 ring-brand-900/40 sm:px-10">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative">
        <h2 className="text-3xl font-bold tracking-tight">
          {t.landing.ctaTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-white/75">
          {t.landing.ctaSubtitle}
        </p>
        <Button
          size="lg"
          asChild
          className={`mt-7 px-8 ${GRADIENT_BUTTON}`}
        >
          <Link href="/register">
            {t.landing.ctaButton}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        </div>
      </section>
      </Reveal>

      {/* Sticky mobile CTA — trial always one tap away on phones. */}
      <div className="fixed inset-x-3 bottom-3 z-40 flex items-center gap-2 rounded-full border border-brand-100 bg-white/95 p-2 shadow-2xl shadow-brand-950/25 backdrop-blur sm:hidden dark:border-white/10 dark:bg-brand-950/95">
        <Button asChild className={`h-11 flex-1 ${GRADIENT_BUTTON}`}>
          <Link href="/register">
            {t.landing.heroTrial}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        <Button
          variant="outline"
          asChild
          className="h-11 shrink-0 rounded-full px-4"
        >
          <Link href="#pricing">{t.landing.heroPricing}</Link>
        </Button>
      </div>
    </div>
  );
}
