import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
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
    <div className="flex min-h-screen flex-col">
      <div className="sticky top-3 z-50 mx-auto w-full max-w-6xl px-4 pt-3">
        <header className="flex items-center justify-between gap-2 rounded-full border bg-white/95 px-2 py-1.5 shadow-sm backdrop-blur sm:gap-4 sm:px-4 sm:py-2">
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
      <main className="flex-1 pt-6">{children}</main>
      <footer className="border-t px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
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
      </footer>
    </div>
  );
}
