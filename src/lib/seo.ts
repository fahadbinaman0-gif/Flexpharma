import type { Metadata } from "next";

/**
 * Shared SEO identity (owner 2026-12-22: Google-e flexpharma /
 * flex pharma search-e samne ashe na). One source for the site
 * name, title and description so every public page tells Google
 * the same thing: Flexpharma (also written Flex Pharma) is
 * pharmacy management software for Bangladesh, in Bangla and
 * English. Honest copy only — no ranking claims, no stuffing.
 */
export const SITE_URL = "https://flexpharma.bond";
export const SITE_NAME = "Flexpharma";
export const SITE_TITLE =
  "Flexpharma — Pharmacy Management Software in Bangladesh";
export const SITE_DESCRIPTION =
  "Flexpharma (Flex Pharma) is pharmacy management software and a pharmacy app for Bangladesh: strip & piece POS sales, stock and expiry alerts, customer dues, WhatsApp invoices and reports — in Bangla and English, with a 14-day free trial.";

/**
 * Other ways people write the name (owner 2026-12-22: banan bhul
 * likhe search korleo jeno site ashe). Google mostly corrects
 * spelling itself; these honest variants in schema alternateName
 * help it tie "Flex Pharma" / "FlexPharma BD" to this site.
 * No hidden text, no stuffing — visible copy stays clean.
 */
export const SITE_ALTERNATE_NAMES = [
  "Flex Pharma",
  "FlexPharma BD",
  "Flexpharma Bangladesh",
];

export const SITE_KEYWORDS = [
  "Flexpharma",
  "Flex Pharma",
  "FlexPharma BD",
  "Flexpharma Bangladesh",
  "flexfarma",
  "pharmacy software",
  "pharmacy management",
  "pharmacy management software",
  "pharmacy management system",
  "pharma software",
  "pharmacy app Bangladesh",
  "Bangladeshi pharmacy app",
  "pharmacy billing software Bangladesh",
  "pharmacy inventory software",
  "medicine shop management software",
  "drug store software BD",
  "drug store management software",
  "medicine shop POS",
  "pharmacy inventory management",
  "chemist shop software",
  "retail pharmacy software",
  "pharmacy management software Bangladesh",
  "pharmacy software Bangladesh",
  "pharmacy software BD",
  "farmacy software",
  "pharmacy POS Bangladesh",
  "medicine shop software",
  "ফার্মেসি ম্যানেজমেন্ট সফটওয়্যার",
  "ফার্মেসি সফটওয়্যার",
  "ওষুধের দোকান সফটওয়্যার",
  "ওষুধের দোকানের সফটওয়্যার",
  "ফার্মেসি পস সফটওয়্যার",
  "ফার্মেসি অ্যাপ",
  "বাংলাদেশের ফার্মেসি অ্যাপ",
  "ঔষধের দোকান ব্যবস্থাপনা",
];

/**
 * Search Console / Bing verification tokens come from the
 * environment only — never a made-up value in code. Set
 * NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION (and optionally
 * NEXT_PUBLIC_BING_SITE_VERIFICATION) in Vercel after adding
 * the property, then redeploy.
 */
function verification(): Metadata["verification"] {
  const google = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  const bing = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;
  if (!google && !bing) return undefined;
  return {
    ...(google ? { google } : {}),
    ...(bing ? { other: { "msvalidate.01": bing } } : {}),
  };
}

/** Metadata for a public page: canonical, OpenGraph, Twitter. */
export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title,
    description,
    keywords: SITE_KEYWORDS,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path === "/" ? "" : path}`,
      siteName: SITE_NAME,
      locale: "en_BD",
      alternateLocale: ["bn_BD"],
      type: "website",
      images: [
        {
          url: `${SITE_URL}/flexpharma-mark.png`,
          width: 512,
          height: 512,
          alt: "Flexpharma — pharmacy management software for Bangladesh",
        },
      ],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: [`${SITE_URL}/flexpharma-mark.png`],
    },
  };
}

export const rootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: SITE_TITLE,
    template: "%s | Flexpharma",
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  authors: [{ name: "Fahad Bin Aman", url: "https://www.mdfahad.cyou/" }],
  creator: "Fahad Bin Aman",
  publisher: SITE_NAME,
  category: "Business software",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: verification(),
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "en_BD",
    alternateLocale: ["bn_BD"],
    type: "website",
    images: [
      {
        url: `${SITE_URL}/flexpharma-mark.png`,
        width: 512,
        height: 512,
        alt: "Flexpharma — pharmacy management software for Bangladesh",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [`${SITE_URL}/flexpharma-mark.png`],
  },
};
