import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { getPublicCatalogCount } from "@/lib/server/catalog";
import { getPlanPrices } from "@/lib/server/plan-prices";
import { pageMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * Buying guide (owner, 2026-12-22): competitors rank on Google
 * with a guide page, not only a landing page. Short honest
 * sections from the owner's draft — what to check, what it
 * should cost (market range checked December 2026, no vendor
 * names), what Flexpharma gives. Prices and the catalog count
 * are live; no fake claims, no testimonials.
 */
export async function generateMetadata(): Promise<Metadata> {
  const prices = await getPlanPrices();
  return pageMetadata({
    title: "Pharmacy Software in Bangladesh: How to Choose (2026 Guide)",
    description: `How to choose pharmacy management software in Bangladesh: strip & piece POS, batch expiry, dues, offline selling and honest monthly prices. Flexpharma starts at ৳${prices.starter}/month with a 14-day free trial.`,
    path: "/guide",
  });
}

export default async function GuidePage() {
  const [t, locale, catalogCount, prices] = await Promise.all([
    getServerDictionary(),
    getServerLocale(),
    getPublicCatalogCount(),
    getPlanPrices(),
  ]);
  const g = t.guide;
  const starter = prices.starter.toLocaleString(
    locale === "bn" ? "bn-BD" : "en-US",
  );
  const catalog = catalogCount.toLocaleString(
    locale === "bn" ? "bn-BD" : "en-US",
  );
  const checks = [
    { title: g.check1Title, body: g.check1Body },
    { title: g.check2Title, body: g.check2Body },
    { title: g.check3Title, body: g.check3Body },
    { title: g.check4Title, body: g.check4Body },
    { title: g.check5Title, body: g.check5Body },
    { title: g.check6Title, body: g.check6Body },
    { title: g.check7Title, body: g.check7Body },
    { title: g.check8Title, body: g.check8Body },
  ];
  const flex = [g.flex1, g.flex2, g.flex3, g.flex4, g.flex5, g.flex6].map(
    (line) => line.replace("{catalog}", catalog),
  );
  const faqs = [
    { q: g.faqQ1, a: g.faqA1 },
    { q: g.faqQ2, a: g.faqA2 },
    { q: g.faqQ3, a: g.faqA3 },
    { q: g.faqQ4, a: g.faqA4 },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Article",
                headline:
                  "Pharmacy Software in Bangladesh: How to Choose (2026 Guide)",
                description:
                  "What to check, what pharmacy software should cost in Bangladesh, and what Flexpharma gives you.",
                inLanguage: ["en-BD", "bn-BD"],
                author: { "@type": "Organization", name: SITE_NAME },
                publisher: { "@type": "Organization", name: SITE_NAME },
                mainEntityOfPage: `${SITE_URL}/guide`,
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

      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700 dark:text-brand-300">
        {g.eyebrow}
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {g.title}
      </h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">{g.subtitle}</p>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">
        {g.checkTitle}
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {checks.map((item, index) => (
          <article
            key={item.title}
            className="rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] dark:border-white/10 dark:bg-brand-950"
          >
            <p className="flex items-center gap-2.5 font-semibold">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-brand-500 to-brand-800 text-xs font-bold text-white">
                {index + 1}
              </span>
              {item.title}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {item.body}
            </p>
          </article>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">{g.priceTitle}</h2>
      <div className="mt-6 rounded-2xl border border-brand-100 bg-gradient-to-b from-brand-50 to-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] sm:p-6 dark:border-white/10 dark:from-white/[0.04] dark:to-transparent">
        <p className="leading-relaxed text-muted-foreground">
          {g.priceBody.replace("{starter}", starter)}
        </p>
        <p className="mt-4">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-200"
          >
            {g.priceCta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </p>
      </div>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">{g.flexTitle}</h2>
      <ul className="mt-6 space-y-3">
        {flex.map((line) => (
          <li key={line} className="flex items-start gap-3">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-white/10 dark:text-brand-200">
              <Check className="size-4" aria-hidden="true" />
            </span>
            <span className="leading-relaxed">{line}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">{g.faqTitle}</h2>
      <div className="mt-6 space-y-6">
        {faqs.map((item) => (
          <section key={item.q}>
            <h3 className="text-lg font-medium">{item.q}</h3>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {item.a}
            </p>
          </section>
        ))}
      </div>

      <section className="relative mt-14 overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-950 via-brand-900 to-brand-950 px-5 py-12 text-center text-white shadow-2xl shadow-brand-950/25 ring-1 ring-brand-900/40 sm:px-10">
        <h2 className="text-3xl font-bold tracking-tight">{g.ctaTitle}</h2>
        <p className="mx-auto mt-3 max-w-xl text-white/75">{g.ctaBody}</p>
        <Button
          size="lg"
          asChild
          className="mt-7 rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-8 shadow-lg shadow-brand-900/30 ring-1 ring-inset ring-white/25 hover:shadow-xl"
        >
          <Link href="/register">{g.ctaButton}</Link>
        </Button>
      </section>
    </div>
  );
}
