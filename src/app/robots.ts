import type { MetadataRoute } from "next";

/**
 * robots.txt (SEO, user 2026-12-10): search engines may crawl the
 * public pages only. The app itself (dashboard, POS, settings,
 * admin), the auth pages and the per-sale invoice links stay out —
 * they need a session or a private URL, so indexing them would only
 * surface login walls. The sitemap lists the public pages.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard",
          "/pos",
          "/inventory",
          "/medicines",
          "/directory",
          "/purchases",
          "/suppliers",
          "/customers",
          "/expenses",
          "/reports",
          "/sales",
          "/branches",
          "/staff",
          "/settings",
          "/admin",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/create-pharmacy",
          "/i",
          "/offline",
          "/appointments",
          "/prescriptions",
          "/debtors",
          "/stock-takes",
          "/setup",
          "/join",
          "/auth/",
        ],
      },
    ],
    sitemap: "https://flexpharma.bond/sitemap.xml",
    host: "https://flexpharma.bond",
  };
}
