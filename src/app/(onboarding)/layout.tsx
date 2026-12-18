import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { LanguageToggle } from "@/components/layout/language-toggle";
import {
  getActiveMembershipForUser,
  getCurrentUser,
} from "@/lib/server/membership";

/**
 * Onboarding layout: only signed-in users without a pharmacy get here.
 * - Not signed in        → /login
 * - Already has a pharmacy → /dashboard (never create a duplicate)
 *
 * force-dynamic: the guard reads the session cookie, so this must render
 * per request, never from a build-time static prerender. `connection()`
 * is the Cache Components way to say so, and `instant = false` allows
 * this blocking guard route.
 */
export const instant = false;

export default async function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const membership = await getActiveMembershipForUser();
  if (membership) redirect("/dashboard");

  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2.5">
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
      <main className="flex flex-1 items-center justify-center px-4 pb-10">
        {children}
      </main>
      <footer className="px-4 py-4 text-center text-xs text-muted-foreground">
        Flexpharma — Manage Your Pharmacy. Simplify Your Business.
      </footer>
    </div>
  );
}
