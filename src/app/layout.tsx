import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_Bengali } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { LanguageProvider } from "@/lib/i18n/language-context";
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
  title: "Flexpharma — Pharmacy Management for Bangladesh",
  description:
    "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
  openGraph: {
    title: "Flexpharma — Pharmacy Management for Bangladesh",
    description:
      "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
    url: "https://flexpharma.vercel.app",
    siteName: "Flexpharma",
    type: "website",
    images: [
      {
        url: "https://flexpharma.vercel.app/flexpharma-mark.png",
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
          flashes light when the user chose dark. Runs before React
          hydrates; it only adds a class, so it cannot mismatch the
          server render. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{var t=localStorage.getItem("flexpharma-theme");if(t==="dark"){document.documentElement.classList.add("dark")}}catch(e){}`,
        }}
      />
      <body className="min-h-full">
        <LanguageProvider>
          <Toaster position="top-center" richColors closeButton />
          <Suspense>
            <ToastListener />
          </Suspense>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
