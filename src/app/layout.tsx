import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_Bengali } from "next/font/google";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SerwistProvider } from "@serwist/turbopack/react";
import { Toaster } from "sonner";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { OfflineBanner } from "@/components/offline-banner";
import { ToastListener } from "@/components/layout/toast-listener";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-noto-bengali",
  subsets: ["bengali", "latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://flexpharma.bond"),
  title: "Flexpharma — Pharmacy Management for Bangladesh",
  description:
    "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
  openGraph: {
    title: "Flexpharma — Pharmacy Management for Bangladesh",
    description:
      "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
    url: "https://flexpharma.bond",
    siteName: "Flexpharma",
    type: "website",
    images: [
      {
        url: "https://flexpharma.bond/flexpharma-mark.png",
        width: 512,
        height: 512,
        alt: "Flexpharma",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Flexpharma — Pharmacy Management for Bangladesh",
    description:
      "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // lang stays "en" in the static HTML: reading the locale cookie here
  // would make every page (including the public landing) dynamic and
  // break the /_not-found prerender. The LanguageProvider corrects
  // document.documentElement.lang on hydration, and server pages read
  // the cookie themselves via getServerDictionary().
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${notoBengali.variable} h-full antialiased`}
    >
      {/* Applies the saved theme before first paint so the page never
          flashes light when the user chose dark — including System
          with a dark OS, which only the browser can know (matchMedia
          runs here, pre-paint, so there is no flash either way).
          No stored choice stays light, as before System existed.
          Runs before React hydrates; it only adds a class, so it
          cannot mismatch the server render. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{var t=localStorage.getItem("flexpharma-theme");var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark")}document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}`,
        }}
      />
      <body className="min-h-full">
        <LanguageProvider>
          {/* Registers the service worker (production only) and
            serves the app shell offline. cacheOnNavigation is ON:
            App Router navigations are soft (pushState), so without
            it a page reached from the sidebar is never cached and
            its offline reload falls back to /offline (found live
            2026-12-06: /pos reloaded offline showed the fallback
            even after visiting it). The cache is only USED offline
            — NetworkFirst still fetches live data whenever the
            network answers, so it cannot show stale stock as live. */}
          <SerwistProvider
            swUrl="/serwist/sw.js"
            cacheOnNavigation={true}
            disable={process.env.NODE_ENV === "development"}
          >
            <OfflineBanner />
            <Toaster position="top-center" richColors closeButton />
            <Suspense>
              <ToastListener />
            </Suspense>
            {children}
            {/* Web Analytics (user, 2026-12-10): Vercel Analytics
              counts page views — visitors, top pages, referrers,
              countries, devices — shown in the Vercel dashboard
              (project → Analytics). Production only: preview
              deployments would burn the free 50,000 events/month
              for nothing, and local dev has no real visitors. */}
            {process.env.VERCEL_ENV === "production" ? (
              <Analytics />
            ) : null}
          </SerwistProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
