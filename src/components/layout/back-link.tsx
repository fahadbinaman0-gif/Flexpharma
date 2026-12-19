import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one professional back button (owner, 2026-12-19): a pill with
 * the arrow in a brand-tinted circle and a short label, shown at the
 * top of sub-pages (Settings sections, Reports, setup shelves…) so
 * going back looks the same everywhere.
 */
export function BackLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group mb-4 inline-flex items-center gap-2 rounded-full border bg-card py-1.5 pl-1.5 pr-3.5 text-sm font-medium shadow-sm outline-none transition-all hover:-translate-y-px hover:border-brand-600 hover:text-brand-700 hover:shadow focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:translate-y-0 dark:hover:text-brand-300",
        className,
      )}
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white dark:bg-brand-950/60 dark:text-brand-300 dark:group-hover:bg-brand-600">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
      </span>
      {label}
    </Link>
  );
}
