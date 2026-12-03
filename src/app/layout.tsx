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
  title: "Flexpharma — Manage Your Pharmacy. Simplify Your Business.",
  description:
    "Multi-tenant SaaS for independent retail pharmacies in Bangladesh: inventory, batch stock, expiry, purchases, POS sales, expenses and reports.",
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
