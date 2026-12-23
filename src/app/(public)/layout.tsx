import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Phone } from "lucide-react";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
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
          <nav className="hidden items-center gap-1 text-sm font-medium md:flex">
            <Link href="/pricing" className="rounded-full px-3 py-1.5 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/10">
              {t.landing.navPricing}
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
      <footer className="border-t border-brand-200/60 bg-gradient-to-b from-brand-100/70 to-brand-50 px-4 pb-28 pt-12 sm:px-6 sm:pb-12 dark:from-white/[0.04] dark:to-transparent">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 text-center text-sm text-muted-foreground">
          {/* The FA Group line sits on top now (user, 2026-12-06):
              it replaces the "Pharmacy management for Bangladesh"
              tagline here — the tagline stays on the hero, it is just
              not repeated in the footer. */}
          <p className="text-base">
            <span className="font-semibold text-foreground">Flexpharma</span>{" "}
            — A Brand of{" "}
            <Link
              href="https://fagroupco.com"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
            >
              FA Group
            </Link>
          </p>
          {/* Centred small-caps link stack, like the reference footer
              the user sent (user, 2026-12-06). On a laptop the links
              sit in ONE row now (user, 2026-12-11 — the vertical
              stack looked empty and washed out on his laptop screen);
              on phones they stay stacked. The band is a touch deeper
              than before for the same reason. */}
          <nav className="flex flex-col items-center gap-2.5 text-xs font-medium uppercase tracking-[0.2em] sm:flex-row sm:gap-8">
            <Link href="/pricing" className="hover:text-brand-700">
              {t.landing.navPricing}
            </Link>
            <Link href="/faq" className="hover:text-brand-700">
              {t.landing.navFaq}
            </Link>
            <Link href="/guide" className="hover:text-brand-700">
              {t.landing.navGuide}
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
          {/* Square icon buttons, like the reference. Facebook and
              Instagram are icons only for now — the pages are not
              opened yet, so there is nothing to link to (user,
              2026-12-06); the links get added when he gives the page
              URLs. Call and WhatsApp stay linked; the number stays
              hidden, icon only (user, 2026-12-06). */}
          <div className="flex items-center gap-3">
            <span
              title="Facebook"
              aria-label="Facebook"
              className="flex size-10 items-center justify-center rounded-xl border border-brand-200 bg-white/80 shadow-sm transition hover:-translate-y-0.5 text-brand-900/80 dark:border-white/15 dark:bg-white/5 dark:text-brand-100/80"
            >
              <FacebookIcon className="size-5" aria-hidden="true" />
            </span>
            <span
              title="Instagram"
              aria-label="Instagram"
              className="flex size-10 items-center justify-center rounded-xl border border-brand-200 bg-white/80 shadow-sm transition hover:-translate-y-0.5 text-brand-900/80 dark:border-white/15 dark:bg-white/5 dark:text-brand-100/80"
            >
              <InstagramIcon className="size-5" aria-hidden="true" />
            </span>
            <Link
              href="https://wa.me/8801862685903"
              aria-label={t.landing.footerWhatsApp}
              target="_blank"
              rel="noreferrer"
              className="flex size-10 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-sm transition hover:-translate-y-0.5 hover:brightness-110"
            >
              <WhatsappIcon className="size-6" />
            </Link>
            <Link
              href="tel:+8801862685903"
              aria-label={t.landing.footerCall}
              className="flex size-10 items-center justify-center rounded-xl border border-brand-200 bg-white/80 shadow-sm transition hover:-translate-y-0.5 text-brand-900/80 transition hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-brand-100/80 dark:hover:bg-white/10"
            >
              <Phone className="size-5" aria-hidden="true" />
            </Link>
          </div>
          <div className="space-y-1.5">
            <p>{t.landing.footerCopyright}</p>
            {/* Developer credit (owner, 2026-12-21): small line under
                the copyright, name links to his portfolio. */}
            <p className="text-xs">
              {t.landing.footerDevelopedBy}{" "}
              <Link
                href="https://www.mdfahad.cyou/"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
              >
                Fahad Bin Aman
              </Link>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
