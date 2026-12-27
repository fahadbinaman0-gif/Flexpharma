import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getServerLocale } from "@/lib/i18n/server";
import { getPublicCatalogCount } from "@/lib/server/catalog";
import { getPlanPrices } from "@/lib/server/plan-prices";
import { pageMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * Generic-search page (owner, 2026-12-26): people search
 * "pharmacy software", "pharmacy management", "Bangladeshi
 * pharmacy app" — this page answers those searches honestly in
 * plain words, EN and BN. No keyword stuffing, no ranking
 * claims; prices and catalog count are live.
 */
export async function generateMetadata(): Promise<Metadata> {
  const prices = await getPlanPrices();
  return {
    ...pageMetadata({
      title: "Pharmacy Software in Bangladesh — Flexpharma",
    description: `Flexpharma is pharmacy management software for Bangladeshi pharmacies: pharmacy POS with strip & piece billing, stock and expiry alerts, customer dues and reports in Bangla and English. Plans from ৳${prices.starter}/month, 14-day free trial.`,
      path: "/pharmacy-software-bangladesh",
    }),
    title: { absolute: "Pharmacy Software in Bangladesh — Flexpharma" },
  };
}

export default async function PharmacySoftwareBangladeshPage() {
  const [locale, catalogCount, prices] = await Promise.all([
    getServerLocale(),
    getPublicCatalogCount(),
    getPlanPrices(),
  ]);
  const bn = locale === "bn";
  const catalog = catalogCount.toLocaleString(bn ? "bn-BD" : "en-US");
  const starter = prices.starter.toLocaleString(bn ? "bn-BD" : "en-US");

  const c = bn
    ? {
        eyebrow: "ফার্মেসি ম্যানেজমেন্ট সফটওয়্যার",
        title: "বাংলাদেশের ফার্মেসি সফটওয়্যার",
        intro: `Flexpharma বাংলাদেশের ফার্মেসি ও ঔষধের দোকানের জন্য তৈরি ফার্মেসি ম্যানেজমেন্ট সফটওয়্যার। কাউন্টারে পাতা ও পিস ধরে POS বিক্রয়, ব্যাচভিত্তিক স্টক ও মেয়াদ সতর্কতা, কাস্টমারের বাকি আর রিপোর্ট — সব এক অ্যাপে, বাংলা ও ইংরেজিতে। ফোন, ট্যাবলেট বা কম্পিউটারের ব্রাউজারেই চলে, আলাদা কিছু ইনস্টল করতে হয় না।`,
        coversTitle: "ফার্মেসি সফটওয়্যারে যা যা থাকে",
        covers: [
          ["Pharmacy POS বিক্রয়", "পাতা বা পিস ধরে বিল — এক ট্যাপে পুরো পাতা, বারকোড স্ক্যানসহ।"],
          ["স্টক ও মেয়াদ", "ব্যাচ অনুযায়ী স্টক, মেয়াদ শেষের আগেই সতর্কতা, পুরনো ব্যাচ আগে বিক্রি হয়।"],
          ["কাস্টমার ও বাকি", "কার কত বাকি এক নজরে, এক ট্যাপে WhatsApp-এ ইনভয়েস।"],
          ["ক্রয় ও সরবরাহকারী", "ক্রয় যোগ করলেই স্টক আপডেট, সরবরাহকারীর বকেয়া হিসাবসহ।"],
          ["রিপোর্ট ও হিসাব", "বিক্রয়, স্টকের মূল্য ও আসল লাভ আলাদা করে স্পষ্ট।"],
          ["কর্মী ও ভূমিকা", "ইমেইলে কর্মী আমন্ত্রণ, ভূমিকা অনুযায়ী অ্যাক্সেস — আপনার ডেটা আপনারই।"],
        ],
        madeTitle: "বাংলাদেশি ফার্মেসির জন্য তৈরি",
        made: [
          `DGDA নিবন্ধিত ${catalog} ঔষধের ক্যাটালগ — খুঁজে ট্যাপ করলেই স্টকে যোগ।`,
          "ইন্টারনেট না থাকলেও বিক্রি চলে; নেট ফিরলে সিঙ্ক হয়ে যায়।",
          "Excel থেকে আপনার ঔষধের তালিকা আনা যায় কয়েক মিনিটে।",
          `প্ল্যান শুরু মাসে ৳${starter} থেকে, ১৪ দিনের ফ্রি ট্রায়াল — কার্ড লাগবে না।`,
        ],
        faqTitle: "সাধারণ জিজ্ঞাসা",
        faqs: [
          ["ফার্মেসি সফটওয়্যার কী?", "ঔষধের দোকানের বিক্রয়, স্টক, মেয়াদ, বাকি ও হিসাব এক জায়গায় রাখার সফটওয়্যার। Flexpharma দিয়ে কাউন্টারে বিল, স্টকের হিসাব আর রিপোর্ট এক অ্যাপেই হয়।"],
          ["এটা কি ফার্মেসি অ্যাপ, নাকি সফটওয়্যার?", "দুটোই বলা যায় — Flexpharma ব্রাউজারে চলে, তাই ফোনে অ্যাপের মতো ব্যবহার করা যায়, আবার কম্পিউটারেও একই হিসাব দেখা যায়।"],
          ["দাম কত?", `মাসিক প্ল্যান ৳${starter} থেকে শুরু। প্রতিটি প্ল্যানে পুরো অ্যাপ থাকে; পার্থক্য শুধু কর্মীর অ্যাকাউন্ট, ঔষধ ও শাখার সংখ্যায়।`],
          ["ফ্রি ট্রায়াল আছে কি?", "হ্যাঁ, ১৪ দিনের ফ্রি ট্রায়াল — কার্ড লাগবে না, পুরো অ্যাপ ব্যবহার করা যায়।"],
        ],
        ctaTrial: "ফ্রি ট্রায়াল শুরু করুন",
        ctaPricing: "মূল্য দেখুন",
        ctaGuide: "কেনার গাইড পড়ুন",
      }
    : {
        eyebrow: "Pharmacy management software",
        title: "Pharmacy Software in Bangladesh",
        intro: `Flexpharma is pharmacy management software made for Bangladeshi pharmacies and medicine shops. Strip and piece POS billing at the counter, batch-wise stock with expiry alerts, customer dues and clear reports — all in one pharmacy app, in Bangla and English. It runs in the browser on your phone, tablet or computer, with nothing to install.`,
        coversTitle: "What pharmacy management software covers",
        covers: [
          ["Pharmacy POS billing", "Sell by the strip or piece — one tap adds a whole strip, with barcode scanning."],
          ["Stock and expiry", "Batch-wise inventory, alerts before medicines expire, oldest batch sells first."],
          ["Customers and dues", "See who owes what at a glance, send the invoice to WhatsApp in one tap."],
          ["Purchases and suppliers", "Add a purchase and stock updates itself, supplier dues tracked too."],
          ["Reports and accounts", "Sales, stock value and real profit, clearly separate."],
          ["Staff and roles", "Invite staff by email with role-based access — your data stays yours."],
        ],
        madeTitle: "Made for Bangladeshi pharmacies",
        made: [
          `A catalog of ${catalog} DGDA registered medicines — search, tap, add to stock.`,
          "Keep selling without internet; sales sync when you are back online.",
          "Bring your medicine list from Excel in minutes.",
          `Plans start at ৳${starter}/month with a 14-day free trial — no card needed.`,
        ],
        faqTitle: "Common questions",
        faqs: [
          ["What is pharmacy software?", "Software that keeps a medicine shop's sales, stock, expiry dates, customer dues and accounts in one place. With Flexpharma, counter billing, inventory and reports all happen in one app."],
          ["Is Flexpharma a pharmacy app or software?", "Both, in a way — Flexpharma runs in the browser, so it works like an app on your phone and shows the same accounts on a computer."],
          ["How much does it cost?", `Monthly plans start at ৳${starter}. Every plan includes the full app; only staff accounts, medicines and branches differ.`],
          ["Is there a free trial?", "Yes — a 14-day free trial with the full app, and no card needed to start."],
        ],
        ctaTrial: "Start Free Trial",
        ctaPricing: "See pricing",
        ctaGuide: "Read the buying guide",
      };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebPage",
                name: "Pharmacy Software in Bangladesh — Flexpharma",
                url: `${SITE_URL}/pharmacy-software-bangladesh`,
                inLanguage: ["en-BD", "bn-BD"],
                isPartOf: { "@id": `${SITE_URL}/#website` },
                about: { "@type": "SoftwareApplication", name: SITE_NAME },
              },
              {
                "@type": "BreadcrumbList",
                itemListElement: [
                  { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: "Pharmacy Software in Bangladesh",
                    item: `${SITE_URL}/pharmacy-software-bangladesh`,
                  },
                ],
              },
              {
                "@type": "FAQPage",
                mainEntity: c.faqs.map(([q, a]) => ({
                  "@type": "Question",
                  name: q,
                  acceptedAnswer: { "@type": "Answer", text: a },
                })),
              },
            ],
          }).replace(/</g, "\\u003c"),
        }}
      />

      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700 dark:text-brand-300">
        {c.eyebrow}
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {c.title}
      </h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">{c.intro}</p>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">
        {c.coversTitle}
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {c.covers.map(([title, body]) => (
          <article
            key={title}
            className="rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] dark:border-white/10 dark:bg-brand-950"
          >
            <p className="font-semibold">{title}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {body}
            </p>
          </article>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">{c.madeTitle}</h2>
      <ul className="mt-5 space-y-3">
        {c.made.map((line) => (
          <li key={line} className="flex items-start gap-2.5 leading-relaxed">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white">
              <Check className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">{c.faqTitle}</h2>
      <div className="mt-5 space-y-3">
        {c.faqs.map(([q, a]) => (
          <details
            key={q}
            className="rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] dark:border-white/10 dark:bg-brand-950"
          >
            <summary className="cursor-pointer font-semibold">{q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {a}
            </p>
          </details>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-3">
        <Button asChild className="rounded-full">
          <Link href="/register">
            {c.ctaTrial}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        <Link
          href="/pricing"
          className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-200"
        >
          {c.ctaPricing}
        </Link>
        <Link
          href="/guide"
          className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-200"
        >
          {c.ctaGuide}
        </Link>
      </div>
    </div>
  );
}
