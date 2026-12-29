import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Phone } from "lucide-react";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { MobileMenu } from "@/components/landing/mobile-menu";
import { ContactChat } from "@/components/landing/contact-chat";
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

/** Brand glyphs lucide no longer ships — Facebook and Instagram
    were removed as deprecated brand icons, so they are drawn inline
    in lucide's stroke style to match the Phone icon. They are icons
    only for now: the pages are not opened yet, so there is nothing
    to link to (user, 2026-12-06). */
function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const t = await getServerDictionary();

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <div className="sticky top-3 z-50 mx-auto w-full max-w-6xl px-4 pt-3">
        <header className="flex items-center justify-between gap-2 rounded-full border border-brand-100 bg-white/90 px-2 py-1.5 shadow-[0_12px_40px_-12px_rgb(10_43_67/0.35)] ring-1 ring-white/60 backdrop-blur-xl sm:gap-4 sm:px-4 sm:py-2 dark:border-white/10 dark:bg-brand-950/90 dark:ring-white/10">
          <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Image
              src="/flexpharma-mark.png"
              alt="Flexpharma logo"
              width={36}
              height={36}
              className="size-8 max-w-none shrink-0 rounded-lg object-contain sm:size-9"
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
          <nav className="hidden items-center gap-1 text-sm font-medium lg:flex">
            <Link href="/#features" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
              {t.landing.navFeatures}
            </Link>
            <Link href="/pricing" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
              {t.landing.navPricing}
            </Link>
            <Link href="/guide" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
              {t.landing.navGuide}
            </Link>
            <Link href="/faq" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
              {t.landing.navFaq}
            </Link>
            <Link href="/contact" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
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
              className="hidden rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25 hover:shadow-lg sm:inline-flex"
            >
              <Link href="/register">{t.landing.navStartTrial}</Link>
            </Button>
            <MobileMenu />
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
      {/* Premium compact footer (owner, 2026-12-23): dark brand
          gradient, logo brand row, pill links wrapping in rows
          (no tall stack on phones), tidy icon row, divider, then
          copyright + developer credit. Bottom padding keeps the
          sticky mobile CTA clear of the credit line. FA Group and
          developer links kept; Facebook icon links to the
          Flexpharma Page (owner, 2026-12-27) and Instagram
          icon to @flexpharmabd (owner, 2026-12-28). */}
      <footer className="relative overflow-hidden bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950 px-4 pb-32 pt-10 text-brand-100 sm:px-6 sm:pb-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-teal-400/15 blur-3xl"
        />
        <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-6 text-center">
          <div className="flex flex-col items-center gap-3">
            <span className="flex items-center gap-2.5">
              <Image
                src="/flexpharma-mark.png"
                alt="Flexpharma logo"
                width={40}
                height={40}
                className="size-10 rounded-xl bg-white/95 object-contain p-0.5 shadow-lg shadow-black/25"
              />
              <span className="text-xl font-bold tracking-tight text-white">
                Flexpharma
              </span>
            </span>
            <p className="rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1 text-xs text-brand-100/85">
              Flexpharma — A Brand of{" "}
              <Link
                href="https://fagroupco.com"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-teal-300 hover:underline"
              >
                FA Group
              </Link>
            </p>
          </div>
          <nav className="flex max-w-md flex-wrap items-center justify-center gap-2 text-[13px] font-medium sm:max-w-none">
            {[
              ["/pricing", t.landing.navPricing],
              ["/faq", t.landing.navFaq],
              ["/guide", t.landing.navGuide],
              ["/pharmacy-software-bangladesh", t.landing.seoPageCta],
              ["/contact", t.landing.navContact],
              ["/privacy", t.landing.footerPrivacy],
              ["/terms", t.landing.footerTerms],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-brand-50/90 transition hover:border-teal-300/40 hover:bg-white/12 hover:text-white"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="https://www.facebook.com/profile.php?id=61598121746255"
              title="Facebook"
              aria-label="Facebook"
              target="_blank"
              rel="noopener noreferrer"
              className="flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-brand-50/90 transition hover:-translate-y-0.5 hover:bg-white/15"
            >
              <FacebookIcon className="size-[18px]" aria-hidden="true" />
            </Link>
            <Link
              href="https://www.instagram.com/flexpharmabd/"
              title="Instagram"
              aria-label="Instagram"
              target="_blank"
              rel="noopener noreferrer"
              className="flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-brand-50/90 transition hover:-translate-y-0.5 hover:bg-white/15"
            >
              <InstagramIcon className="size-[18px]" aria-hidden="true" />
            </Link>
            <Link
              href="https://wa.me/8801862685903"
              aria-label={t.landing.footerWhatsApp}
              target="_blank"
              rel="noreferrer"
              className="flex size-10 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-emerald-950/40 transition hover:-translate-y-0.5 hover:brightness-110"
            >
              <WhatsappIcon className="size-5" />
            </Link>
            <Link
              href="tel:+8801862685903"
              aria-label={t.landing.footerCall}
              className="flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-brand-50/90 transition hover:-translate-y-0.5 hover:bg-white/15"
            >
              <Phone className="size-[18px]" aria-hidden="true" />
            </Link>
          </div>
          <div className="w-full space-y-1.5 border-t border-white/10 pt-5 text-[13px] text-brand-100/70">
            <p>{t.landing.footerCopyright}</p>
            {/* Developer credit (owner, 2026-12-21): small line under
                the copyright, name links to his portfolio. */}
            <p className="text-xs">
              {t.landing.footerDevelopedBy}{" "}
              <Link
                href="https://www.mdfahad.cyou/"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-teal-300 hover:underline"
              >
                Fahad Bin Aman
              </Link>
            </p>
          </div>
        </div>
      </footer>
      <ContactChat />
    </div>
  );
}
