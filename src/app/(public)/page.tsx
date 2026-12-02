import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Calculator,
  Check,
  ChevronRight,
  ClipboardList,
  Receipt,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getServerDictionary } from "@/lib/i18n/server";
import { getPublicCatalogCount } from "@/lib/server/catalog";
import { formatBDTNumber } from "@/lib/money";
import { PLANS, PLAN_ORDER } from "@/lib/subscriptions/plans";

/**
 * Landing page (public), rebuilt in the Saasify style the user picked:
 * dark hero, light stats band, pricing with one dark featured card,
 * feature rows, trial steps, dark closing band — all in Flexpharma
 * green, not Saasify's purple.
 *
 * Honest content only: no invented customers, logos, retention or
 * uptime numbers. The hero receipt uses the demo medicines' real
 * selling prices from the seed (Paracetamol ৳30, Amoxicillin ৳100,
 * ORS ৳22); the catalog count comes live from public_catalog_count()
 * (migration 0031) and plan prices come from the app's own data.
 * Prices are proposals, as the pricing page says.
 */
const RECEIPT_LINES = [
  { name: "Paracetamol 500", qty: 2, price: 30 },
  { name: "Amoxicillin 250", qty: 1, price: 100 },
  { name: "ORS Saline", qty: 3, price: 22 },
];

export default async function LandingPage() {
  const [t, catalogCount] = await Promise.all([
    getServerDictionary(),
    getPublicCatalogCount(),
  ]);
  const catalogTotal = catalogCount.toLocaleString("en-US");
  const receiptTotal = RECEIPT_LINES.reduce(
    (sum, line) => sum + line.qty * line.price,
    0,
  );

  const features = [
    {
      icon: Boxes,
      title: t.landing.featureStockTitle,
      body: t.landing.featureStockBody,
    },
    {
      icon: ShoppingCart,
      title: t.landing.featurePurchasesTitle,
      body: t.landing.featurePurchasesBody,
    },
    {
      icon: Receipt,
      title: t.landing.featurePosTitle,
      body: t.landing.featurePosBody,
    },
    {
      icon: ClipboardList,
      title: t.landing.featureExpiryTitle,
      body: t.landing.featureExpiryBody,
    },
    {
      icon: Calculator,
      title: t.landing.featureReportsTitle,
      body: t.landing.featureReportsBody,
    },
    {
      icon: ShieldCheck,
      title: t.landing.featureSecurityTitle,
      body: t.landing.featureSecurityBody,
    },
  ];

  const stats = [
    { value: catalogTotal, unit: null, label: t.landing.statMedicines },
    {
      value: `৳${formatBDTNumber(PLANS.starter.priceMonthly)}`,
      unit: null,
      label: t.landing.statPrice,
    },
    {
      value: "14",
      unit: t.landing.statTrialUnit,
      label: t.landing.statTrial,
    },
    {
      value: "2",
      unit: t.landing.statLanguagesUnit,
      label: t.landing.statLanguages,
    },
  ];

  const trialSteps = [
    { title: t.landing.trialStep1Title, body: t.landing.trialStep1Body },
    { title: t.landing.trialStep2Title, body: t.landing.trialStep2Body },
    { title: t.landing.trialStep3Title, body: t.landing.trialStep3Body },
  ];

  /** Plan taglines in the page language (PLANS.tagline is English-only). */
  const planTaglines = {
    starter: t.landing.planTaglineStarter,
    standard: t.landing.planTaglineStandard,
    professional: t.landing.planTaglineProfessional,
    business: t.landing.planTaglineBusiness,
  } as const;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {/* Hero — dark panel, headline left, POS receipt preview right. */}
      <section className="relative overflow-hidden rounded-[2rem] bg-[#0a1f14] px-6 py-12 text-white sm:px-10 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand-600/30 blur-3xl"
        />
        <div className="relative grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              {t.landing.heroTitleStart}{" "}
              <span className="text-emerald-300">
                {t.landing.heroTitleHighlight}
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">
              {t.landing.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                size="lg"
                asChild
                className="rounded-full bg-brand-600 px-6 hover:bg-brand-500"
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
            <p className="mt-5 text-sm text-white/60">{t.landing.heroNote}</p>
          </div>

          <div className="relative">
            <div className="rounded-2xl bg-white p-5 text-foreground shadow-2xl">
              <div className="flex items-center justify-between">
                <p className="font-semibold">{t.landing.receiptTitle}</p>
                <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                  {t.landing.receiptFefo}
                </span>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {RECEIPT_LINES.map((line) => (
                  <li
                    key={line.name}
                    className="flex items-center justify-between gap-3"
                  >
                    <span>
                      {line.name}
                      <span className="text-muted-foreground">
                        {" "}
                        × {line.qty}
                      </span>
                    </span>
                    <span className="font-medium">
                      ৳{formatBDTNumber(line.qty * line.price)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-sm font-semibold">
                <span>{t.landing.receiptTotal}</span>
                <span>৳{formatBDTNumber(receiptTotal)}</span>
              </div>
            </div>
            <div className="mt-4 flex w-fit items-baseline gap-2 rounded-2xl border bg-white px-4 py-3 text-foreground shadow-xl">
              <span className="text-2xl font-bold text-brand-700">{catalogTotal}</span>
              <span className="text-xs text-muted-foreground">
                {t.landing.receiptCatalog}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Stats band — real numbers only. */}
      <section className="mt-6 rounded-[2rem] bg-brand-50/70 px-6 py-12 sm:px-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">
              {t.landing.statsTitle}
            </h2>
            <p className="mt-3 text-muted-foreground">
              {t.landing.statsSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border bg-white p-5 shadow-sm"
              >
                <p className="text-3xl font-bold tracking-tight text-brand-700">
                  {stat.value}
                  {stat.unit ? (
                    <span className="ml-1.5 text-lg font-semibold">
                      {stat.unit}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing — prices and limits from PLANS, Professional featured. */}
      <section className="mt-16">
        <h2 className="text-center text-3xl font-bold tracking-tight">
          {t.landing.pricingTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-muted-foreground">
          {t.landing.pricingSubtitle}
        </p>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {t.landing.pricingNote}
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
                    ? "relative rounded-2xl bg-[#0a1f14] p-6 text-white shadow-xl"
                    : "rounded-2xl border bg-white p-6 shadow-sm"
                }
              >
                {featured ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-brand-600 px-3 py-1 text-xs font-medium text-white">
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
                      ? "text-3xl font-bold tracking-tight"
                      : "mt-4 text-3xl font-bold tracking-tight"
                  }
                >
                  ৳{formatBDTNumber(plan.priceMonthly)}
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
                <ul className="mt-5 space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600"
                      aria-hidden="true"
                    />
                    <span>
                      {plan.maxUsers === null
                        ? t.landing.unlimited
                        : plan.maxUsers.toLocaleString("en-BD")}{" "}
                      {plan.maxUsers === 1 ? t.landing.user : t.landing.users}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600"
                      aria-hidden="true"
                    />
                    <span>
                      {plan.maxMedicines === null
                        ? t.landing.unlimited
                        : plan.maxMedicines.toLocaleString("en-BD")}{" "}
                      {plan.maxMedicines === 1
                        ? t.landing.medicine
                        : t.landing.medicines}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-600"
                      aria-hidden="true"
                    />
                    <span>
                      {plan.maxBranches === null
                        ? t.landing.unlimited
                        : plan.maxBranches.toLocaleString("en-BD")}{" "}
                      {plan.maxBranches === 1
                        ? t.landing.branch
                        : t.landing.branches}
                    </span>
                  </li>
                </ul>
                <Button
                  asChild
                  className="mt-6 w-full rounded-full bg-brand-600 hover:bg-brand-500"
                >
                  <Link href="/register">{t.landing.heroTrial}</Link>
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features — heading left, rows right. */}
      <section className="mt-16 grid gap-8 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">
            {t.landing.featuresTitle}
          </h2>
          <p className="mt-3 text-muted-foreground">
            {t.landing.featuresSubtitle}
          </p>
          <Button size="lg" asChild className="mt-6 rounded-full">
            <Link href="/register">
              {t.landing.heroTrial}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <div className="space-y-3">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-4 rounded-2xl border bg-white p-5 shadow-sm"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </div>
                <ChevronRight
                  className="mt-1 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* How the trial works. */}
      <section className="mt-16">
        <h2 className="text-2xl font-bold tracking-tight">
          {t.landing.trialTitle}
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {trialSteps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-2xl border bg-white p-5 shadow-sm"
            >
              <p className="flex size-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {index + 1}
              </p>
              <p className="mt-3 font-medium">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Closing band. */}
      <section className="mt-16 rounded-[2rem] bg-[#0a1f14] px-6 py-12 text-center text-white sm:px-10">
        <h2 className="text-3xl font-bold tracking-tight">
          {t.landing.ctaTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-white/75">
          {t.landing.ctaSubtitle}
        </p>
        <Button
          size="lg"
          asChild
          className="mt-7 rounded-full bg-brand-600 px-8 hover:bg-brand-500"
        >
          <Link href="/register">
            {t.landing.ctaButton}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </section>
    </div>
  );
}
