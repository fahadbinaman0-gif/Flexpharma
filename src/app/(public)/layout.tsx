import type { ReactNode } from "react";
import Link from "next/link";
import { Cross } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/language-toggle";

/**
 * Public shell — landing, pricing, contact, FAQ, privacy, terms.
 * No sidebar, no session needed. Signed-in visitors are sent to the
 * app by the proxy, so this shell is for visitors only.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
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
        <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
          <Link href="/pricing" className="hover:text-brand-700">
            Pricing
          </Link>
          <Link href="/faq" className="hover:text-brand-700">
            FAQ
          </Link>
          <Link href="/contact" className="hover:text-brand-700">
            Contact
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Button variant="ghost" asChild>
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/register">Start free trial</Link>
          </Button>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>PharmacyOS BD — Manage Your Pharmacy. Simplify Your Business.</p>
          <nav className="flex flex-wrap gap-5">
            <Link href="/pricing" className="hover:text-brand-700">
              Pricing
            </Link>
            <Link href="/faq" className="hover:text-brand-700">
              FAQ
            </Link>
            <Link href="/contact" className="hover:text-brand-700">
              Contact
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
