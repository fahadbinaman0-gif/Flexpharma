"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  CircleHelp,
  LayoutGrid,
  Mail,
  Menu,
  Tag,
  X,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Mobile menu for the public header (owner, 2026-12-23 — idea from
 * a competitor screenshot, original Flexpharma design): phones had
 * no way to reach Pricing/Guide/FAQ from the header. A hamburger
 * opens a tidy panel under the floating header bar with the public
 * links, then Log in and Start free trial. Desktop keeps the
 * inline nav (lg and up).
 */
export function MobileMenu() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = [
    { href: "/#features", label: t.landing.navFeatures, icon: LayoutGrid },
    { href: "/pricing", label: t.landing.navPricing, icon: Tag },
    { href: "/guide", label: t.landing.navGuide, icon: BookOpen },
    { href: "/faq", label: t.landing.navFaq, icon: CircleHelp },
    { href: "/contact", label: t.landing.navContact, icon: Mail },
  ];

  return (
    <div className="relative lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? t.landing.menuClose : t.landing.menuOpen}
        className="flex size-9 items-center justify-center rounded-full border border-brand-100 bg-white/80 text-brand-900 transition hover:bg-brand-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/10"
      >
        {open ? (
          <X className="size-[18px]" aria-hidden="true" />
        ) : (
          <Menu className="size-[18px]" aria-hidden="true" />
        )}
      </button>
      {open ? (
        <div className="absolute top-[calc(100%+0.85rem)] right-0 z-50 w-[min(17rem,calc(100vw-2rem))] overflow-hidden rounded-3xl border border-brand-100 bg-white p-2 shadow-2xl shadow-brand-950/25 dark:border-white/10 dark:bg-brand-950">
          <nav className="space-y-0.5">
            {links.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition hover:bg-brand-50 dark:hover:bg-white/[0.06]"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-white/[0.07] dark:text-brand-200">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">{link.label}</span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 space-y-2 border-t border-brand-100 px-1 pt-3 pb-1 dark:border-white/10">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex h-11 items-center justify-center rounded-full border border-brand-200 text-sm font-semibold transition hover:bg-brand-50 dark:border-white/20 dark:hover:bg-white/[0.06]"
            >
              {t.landing.navLogin}
            </Link>
            <Link
              href="/register"
              onClick={() => setOpen(false)}
              className="flex h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 text-sm font-semibold text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25 transition hover:shadow-lg"
            >
              {t.landing.navStartTrial}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
