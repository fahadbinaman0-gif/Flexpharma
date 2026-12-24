import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Check } from "lucide-react";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Auth shell (Phase 2, split-screen in R4 from the PharmaPortal
 * reference): on wide screens the left half is a brand panel — the
 * logo blue-teal brand, the tagline and three short points — and the right
 * half holds the form. On phones the panel hides and the small
 * header above the form stays. Real Supabase authentication lives
 * in Phase 2 (src/lib/server/auth-actions.ts).
 *
 * The layout reads the language cookie for the panel text, so the
 * auth pages render at request time instead of prerendering — the
 * same reason the dashboard pages call connection() first.
 * `instant = false` is the Cache Components way to allow that
 * blocking read (route segment config `dynamic` is not allowed
 * with cacheComponents in this Next.js version).
 */
export const instant = false;
export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  // getServerDictionary() reads the language cookie, so this layout
  // must render at request time — connection() opts out of
  // prerendering before any cookie is read.
  await connection();
  const t = await getServerDictionary();
  const points = [
    t.auth.brandPoint1,
    t.auth.brandPoint2,
    t.auth.brandPoint3,
  ];

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-brand-50 via-background to-brand-50/60 dark:from-brand-950 dark:via-background dark:to-brand-950 lg:grid lg:grid-cols-2 lg:bg-background">
      <div className="hidden bg-brand-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-10">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/flexpharma-mark.png"
            alt="Flexpharma logo"
            width={36}
            height={36}
            className="size-9 max-w-none shrink-0 rounded-md object-contain"
          />
          <span className="leading-tight">
            <span className="block text-[15px] font-bold tracking-tight">
              Flexpharma
            </span>
            <span className="block text-[11px] text-white/80">
              Manage Your Pharmacy. Simplify Your Business.
            </span>
          </span>
        </Link>
        <div>
          <p className="text-2xl font-bold leading-snug">
            {t.auth.loginSubtitle}
          </p>
          <ul className="mt-6 space-y-3 text-sm leading-relaxed text-white/90">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <Check
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/70">
          Flexpharma — Manage Your Pharmacy. Simplify Your Business.
        </p>
      </div>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between px-4 py-4 sm:px-6 lg:justify-end">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 lg:hidden"
          >
            <Image
              src="/flexpharma-mark.png"
              alt="Flexpharma logo"
              width={36}
              height={36}
              className="size-9 max-w-none shrink-0 rounded-md object-contain"
            />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight">
                Flexpharma
              </span>
              <span className="block text-[11px] text-muted-foreground">
                Manage Your Pharmacy. Simplify Your Business.
              </span>
            </span>
          </Link>
          <LanguageToggle />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pb-8 pt-2 sm:items-center">
          {children}
        </main>
        <footer className="px-4 py-4 text-center text-xs text-muted-foreground lg:hidden">
          Flexpharma — Manage Your Pharmacy. Simplify Your Business.
        </footer>
      </div>
    </div>
  );
}
