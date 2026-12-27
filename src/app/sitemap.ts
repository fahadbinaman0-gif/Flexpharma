import type { MetadataRoute } from "next";

/**
 * sitemap.xml (SEO, user 2026-12-10): the public pages only —
 * landing, pricing, guide, FAQ, contact, privacy, terms. The app pages
 * are behind a login and never belong in a sitemap. No per-page
 * dates: the pages change with deploys, not on a schedule, so a
 * made-up date would be dishonest.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://flexpharma.bond";
  const pages: { path: string; priority: number }[] = [
    { path: "", priority: 1 },
    { path: "/pricing", priority: 0.8 },
    { path: "/pharmacy-software-bangladesh", priority: 0.9 },
    { path: "/guide", priority: 0.8 },
    { path: "/faq", priority: 0.7 },
    { path: "/contact", priority: 0.7 },
    { path: "/privacy", priority: 0.5 },
    { path: "/terms", priority: 0.5 },
  ];
  return pages.map(({ path, priority }) => ({
    url: `${base}${path}`,
    changeFrequency: "monthly" as const,
    priority,
    // Landing screenshots in the image sitemap so Google Images
    // can show the real POS/dashboard screens for the brand.
    ...(path === ""
      ? {
          images: [
            `${base}/landing/screenshot-dashboard-v2.webp`,
            `${base}/landing/screenshot-pos-v2.webp`,
            `${base}/landing/screenshot-stock-v2.webp`,
            `${base}/landing/screenshot-expiry-v2.webp`,
          ],
        }
      : {}),
  }));
}
