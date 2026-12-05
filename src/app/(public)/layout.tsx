import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Public shell — landing, pricing, contact, FAQ, privacy, terms.
 * No sidebar, no session needed. Signed-in visitors are sent to the
 * app by the proxy, so this shell is for visitors only.
 *
 * `instant = false` is the Cache Components way to allow reading the
 * language cookie here (same pattern as the auth layout): the header
 * labels follow the language toggle.
 *
 * Header style follows the Saasify sample the user picked: a floating
 * rounded bar over the page, with a green pill Log in button.
 */
export const instant = false;

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = await getServerDictionary();

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <div className="sticky top-3 z-50 mx-auto w-full max-w-6xl px-4 pt-3">
        <header className="flex items-center justify-between gap-2 rounded-full border bg-white/95 px-2 py-1.5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] backdrop-blur sm:gap-4 sm:px-4 sm:py-2 dark:bg-brand-950/95">
          <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Image
              src="/flexpharma-mark.png"
              alt="Flexpharma logo"
              width={36}
              height={36}
              className="size-8 shrink-0 rounded-lg sm:size-9"
            />
            <span className="leading-tight">
              <span className="block text-sm font-bold tracking-tight whitespace-nowrap sm:text-[15px]">
                Flexpharma
              </span>
              <span className="hidden text-[11px] text-muted-foreground sm:block">
                {t.landing.brandTagline}
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
            <Link href="/pricing" className="hover:text-brand-700">
              {t.landing.navPricing}
            </Link>
            <Link href="/faq" className="hover:text-brand-700">
              {t.landing.navFaq}
            </Link>
            <Link href="/contact" className="hover:text-brand-700">
              {t.landing.navContact}
            </Link>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageToggle />
            <Button
              variant="ghost"
              asChild
              className="h-8 rounded-full px-3 text-xs sm:h-10 sm:px-4 sm:text-sm"
            >
              <Link href="/login">{t.landing.navLogin}</Link>
            </Button>
            <Button
              asChild
              className="hidden rounded-full bg-brand-600 hover:bg-brand-500 sm:inline-flex"
            >
              <Link href="/register">{t.landing.navStartTrial}</Link>
            </Button>
          </div>
        </header>
      </div>
      {/* min-w-0: this main is a flex item of the column above, and a
          flex item's automatic minimum is its content's width — without
          this, the pricing table's minimum width (see the landing
          page) widened the whole document on a phone, so the page
          rendered small and centred headings were cut off on the left
          (user, 2026-12-05). The table keeps its own sideways scroll
          inside its wrapper; the document itself never scrolls
          sideways (overflow-x-clip on the root above). */}
      <main className="min-w-0 flex-1 pt-6">{children}</main>
      <footer className="border-t px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 text-sm text-muted-foreground">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p>Flexpharma — {t.landing.brandTagline}</p>
            <nav className="flex flex-wrap gap-5">
              <Link href="/pricing" className="hover:text-brand-700">
                {t.landing.navPricing}
              </Link>
              <Link href="/faq" className="hover:text-brand-700">
                {t.landing.navFaq}
              </Link>
              <Link href="/contact" className="hover:text-brand-700">
                {t.landing.navContact}
              </Link>
              <Link href="/privacy" className="hover:text-brand-700">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-brand-700">
                Terms
              </Link>
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-brand-100 pt-4">
            {/* The business WhatsApp/call number is 01862685903 — the
                same number as bKash/Nagad and the contact page. */}
            <Link
              href="tel:+8801862685903"
              className="flex items-center gap-1.5 hover:text-brand-700"
            >
              <Phone className="size-4" aria-hidden="true" />
              {t.landing.footerCall} +8801862685903
            </Link>
            <Link
              href="https://wa.me/8801862685903"
              className="flex items-center gap-1.5 hover:text-brand-700"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              {t.landing.footerWhatsApp}
            </Link>
          </div>
          <div className="border-t border-brand-100 pt-4">
            <p className="text-center">{t.landing.footerCopyright}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
