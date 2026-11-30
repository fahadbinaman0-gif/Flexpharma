import type { ReactNode } from "react";
import Link from "next/link";
import { Cross } from "lucide-react";
import { LanguageToggle } from "@/components/layout/language-toggle";

/** Centred auth shell — no sidebar. Real Supabase authentication lives in Phase 2 (src/lib/server/auth-actions.ts). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Cross className="size-5" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-bold tracking-tight">
              PharmacyOS BD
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
        PharmacyOS BD — Manage Your Pharmacy. Simplify Your Business.
      </footer>
    </div>
  );
}
