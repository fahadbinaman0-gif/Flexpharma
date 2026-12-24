import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Building2,
  Check,
  Crown,
  MessageCircle,
  Pill,
  Rocket,
  ShoppingCart,
  Store,
  Users,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { formatBDTNumber } from "@/lib/money";
import { PLANS, PLAN_ORDER } from "@/lib/subscriptions/plans";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";
import { getPlanPrices } from "@/lib/server/plan-prices";
import { pageMetadata } from "@/lib/seo";
import { OpenContactButton } from "@/components/landing/contact-chat";

/**
 * Pricing page (public). Limits come from plans.ts; prices are the
 * editable platform prices (owner 2026-12-19) with the PLANS
 * fallback (approved 2026-12-23: 499/999/1,999/3,499+).
 * Premium redesign v2 + compact gradient hero v4 (owner 2026-12-23:
 * tall dark and light-strip heroes both rejected; "Starting from ৳499"
 * price panel removed same day) — icon-tile cards with
 * label/value limit rows, featured Professional, icon included
 * grid and a closing CTA band. Whole-taka prices, EN+BN.
 */
export async function generateMetadata(): Promise<Metadata> {
  const prices = await getPlanPrices();
  return pageMetadata({
    title: "Pharmacy Software Pricing in Bangladesh",
    description: `Flexpharma pharmacy management software pricing for Bangladesh — Starter ৳${prices.starter} to Business ৳${prices.business}+ per month, every plan with POS, stock and expiry alerts. 14-day free trial.`,
    path: "/pricing",
  });
}

const PLAN_ICONS: Record<SubscriptionPlan, LucideIcon> = {
  starter: Store,
  standard: Rocket,
  professional: Crown,
  business: Building2,
};

export default async function PricingPage() {
  const [t, locale, prices] = await Promise.all([
    getServerDictionary(),
    getServerLocale(),
    getPlanPrices(),
  ]);
  const taglines = {
    starter: t.landing.planTaglineStarter,
    standard: t.landing.planTaglineStandard,
    professional: t.landing.planTaglineProfessional,
    business: t.landing.planTaglineBusiness,
  };
  const num = (limit: number | null) =>
    limit === null
      ? t.landing.unlimited
      : limit.toLocaleString(locale === "bn" ? "bn-BD" : "en-US");
  const included: { icon: LucideIcon; text: string }[] = [
    { icon: ShoppingCart, text: t.landing.pricingFeaturePos },
    { icon: Pill, text: t.landing.pricingFeatureCatalog },
    { icon: BellRing, text: t.landing.pricingFeatureExpiry },
    { icon: Users, text: t.landing.pricingFeatureCustomers },
    { icon: MessageCircle, text: t.landing.pricingFeatureWhatsapp },
    { icon: WifiOff, text: t.landing.pricingFeatureOffline },
  ];
  const chips: string[] = [
    t.landing.heroChipTrial,
    t.landing.pricingChipNoCard,
    t.landing.pricingPayNote,
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      {/* ── Hero band: compact gradient (owner 2026-12-23, third design:
          not the tall dark band, not the light price strip) ── */}
      <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-brand-700 via-brand-900 to-brand-950 px-5 py-5 text-white shadow-[0_24px_52px_-24px_rgb(10_43_67/0.55)] sm:px-8 sm:py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 size-64 rounded-full bg-teal-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 left-1/3 size-56 rounded-full bg-brand-400/25 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.16em] text-teal-200 uppercase ring-1 ring-white/20">
                <BadgeCheck className="size-3.5" aria-hidden="true" />
                {t.landing.pricingNote}
              </span>
            </p>
            <h1 className="mt-3 text-[1.7rem] leading-[1.12] font-extrabold tracking-tight text-balance sm:text-4xl">
              {t.landing.pricingTitle}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/75">
              {t.landing.pricingPageIntro}
            </p>
            <ul className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-medium text-white/85">
              {chips.map((text) => (
                <li key={text} className="inline-flex items-center gap-1.5">
                  <Check className="size-4 shrink-0 text-teal-300" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/register"
            className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-6 text-sm font-bold whitespace-nowrap text-brand-900 shadow transition hover:bg-brand-50 sm:w-auto"
          >
            {t.landing.heroTrial}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* ── Plan cards ────────────────────────────────────────── */}
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4 lg:items-stretch">
        {PLAN_ORDER.map((key) => {
          const plan = PLANS[key];
          const featured = key === "professional";
          const Icon = PLAN_ICONS[key];
          // Unlimited limits read in full on one line ("Unlimited
          // staff accounts", owner 2026-12-23) instead of a bare
          // "Unlimited" value beside its label.
          const rows: {
            icon: LucideIcon;
            label: string;
            value: string;
            unlimitedText: string | null;
          }[] = [
            {
              icon: Users,
              label: t.landing.pricingRowUsers,
              value: num(plan.maxUsers),
              unlimitedText:
                plan.maxUsers === null ? t.landing.unlimitedUsers : null,
            },
            {
              icon: Pill,
              label: t.landing.pricingRowMedicines,
              value: num(plan.maxMedicines),
              unlimitedText:
                plan.maxMedicines === null
                  ? t.landing.unlimitedMedicines
                  : null,
            },
            {
              icon: Building2,
              label: t.landing.pricingRowBranches,
              value: num(plan.maxBranches),
              unlimitedText:
                plan.maxBranches === null
                  ? t.landing.unlimitedBranches
                  : null,
            },
          ];
          return (
            <article
              key={key}
              className={
                featured
                  ? "relative flex flex-col overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-brand-800 via-brand-900 to-brand-950 p-6 text-white shadow-2xl shadow-brand-950/40 ring-2 ring-brand-400/60 lg:-my-3 lg:py-9"
                  : "relative flex flex-col overflow-hidden rounded-[1.75rem] border border-brand-100 bg-white p-6 shadow-[0_16px_40px_-18px_rgb(10_43_67/0.35)] transition duration-300 hover:-translate-y-1.5 hover:border-brand-200 hover:shadow-[0_24px_48px_-18px_rgb(10_43_67/0.4)] dark:border-white/10 dark:bg-brand-950"
              }
            >
              {featured ? (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-teal-400/25 blur-3xl"
                  />
                  <span className="absolute top-5 right-5 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-teal-400 to-brand-500 px-3 py-1 text-[11px] font-bold tracking-wide text-white uppercase shadow-lg">
                    <Crown className="size-3.5" aria-hidden="true" />
                    {t.landing.recommended}
                  </span>
                </>
              ) : (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-300 via-brand-500 to-teal-400"
                />
              )}

              <span
                className={
                  featured
                    ? "relative flex size-12 items-center justify-center rounded-2xl bg-white/12 text-teal-300 ring-1 ring-white/25"
                    : "relative flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-700 ring-1 ring-brand-100 dark:from-white/10 dark:to-white/5 dark:text-brand-300 dark:ring-white/10"
                }
              >
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <h2 className="relative mt-4 text-lg font-bold tracking-tight">
                {plan.name}
              </h2>
              <p
                className={
                  featured
                    ? "relative mt-1 min-h-10 text-sm leading-snug text-white/70"
                    : "relative mt-1 min-h-10 text-sm leading-snug text-muted-foreground"
                }
              >
                {taglines[key]}
              </p>

              <div className="relative mt-3">
                {plan.priceNote ? (
                  <p
                    className={
                      featured
                        ? "text-[11px] font-bold tracking-[0.14em] text-white/55 uppercase"
                        : "text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase"
                    }
                  >
                    {t.landing.startingFrom}
                  </p>
                ) : null}
                <p className="flex items-baseline gap-1">
                  <span className="text-[2.6rem] leading-none font-extrabold tracking-tight">
                    ৳{formatBDTNumber(prices[key], locale)}
                  </span>
                  <span
                    className={
                      featured
                        ? "text-sm font-medium text-white/65"
                        : "text-sm font-medium text-muted-foreground"
                    }
                  >
                    {t.landing.perMonth}
                  </span>
                </p>
              </div>

              <ul
                className={
                  featured
                    ? "relative mt-6 flex-1 space-y-1 border-t border-white/15 pt-4"
                    : "relative mt-6 flex-1 space-y-1 border-t border-brand-100 pt-4 dark:border-white/10"
                }
              >
                {rows.map(({ icon: RowIcon, label, value, unlimitedText }) => (
                  <li
                    key={label}
                    className="flex items-center gap-2.5 py-1.5 text-sm"
                  >
                    <span
                      className={
                        featured
                          ? "flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-300"
                          : "flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-white/10 dark:text-brand-300"
                      }
                    >
                      <RowIcon className="size-4" aria-hidden="true" />
                    </span>
                    {unlimitedText ? (
                      <span className="font-bold">{unlimitedText}</span>
                    ) : (
                      <>
                        <span
                          className={
                            featured ? "text-white/75" : "text-muted-foreground"
                          }
                        >
                          {label}
                        </span>
                        <span className="ml-auto font-bold tabular-nums">
                          {value}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>

              {key === "business" ? (
                <OpenContactButton
                  prefill={t.landing.businessPlanMessage}
                  className="relative mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 text-sm font-bold text-white shadow-md shadow-brand-900/25 ring-1 ring-white/25 transition hover:shadow-lg hover:brightness-110"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  {t.landing.talkToUs}
                </OpenContactButton>
              ) : (
                <Link
                  href="/register"
                  className={
                    featured
                      ? "relative mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-brand-900 shadow-lg transition hover:bg-brand-50"
                      : "relative mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 text-sm font-bold text-white shadow-md shadow-brand-900/25 ring-1 ring-white/25 transition hover:shadow-lg hover:brightness-110"
                  }
                >
                  {t.landing.heroTrial}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </article>
          );
        })}
      </div>

      {/* ── Every plan includes ───────────────────────────────── */}
      <section className="mt-10 overflow-hidden rounded-[1.75rem] border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-teal-50/60 p-6 shadow-[0_16px_40px_-20px_rgb(10_43_67/0.3)] dark:border-white/10 dark:from-brand-950 dark:via-brand-950 dark:to-brand-900 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {t.landing.includedInEveryPlan}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t.landing.includedInEveryPlanSub}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600/10 px-3 py-1.5 text-xs font-bold text-brand-800 dark:bg-white/10 dark:text-brand-200">
            <Check className="size-3.5" aria-hidden="true" />
            {t.landing.heroChipTrial}
          </span>
        </div>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {included.map(({ icon: Icon, text }) => (
            <li
              key={text}
              className="flex items-center gap-3 rounded-2xl border border-brand-100/80 bg-white/80 px-4 py-3.5 text-sm font-medium shadow-sm dark:border-white/10 dark:bg-white/5"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-900/20">
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span className="leading-snug">{text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Closing note + CTA ────────────────────────────────── */}
      <p className="mt-8 text-center text-sm text-muted-foreground">
        {t.landing.pricingBusinessNote} {t.landing.pricingQuestions}{" "}
        <Link
          href="/faq"
          className="font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          {t.landing.pricingFaqLink}
        </Link>{" "}
        ·{" "}
        <Link
          href="/contact"
          className="font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
        >
          {t.landing.pricingContactLink}
        </Link>
      </p>
    </div>
  );
}
