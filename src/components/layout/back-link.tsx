import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one professional back button (owner, 2026-12-19): a polished
 * pill with the arrow in a gradient brand circle, a comfortable
 * 44px phone tap target, soft shadow, and a gentle hover/press
 * feel — shown at the top of sub-pages so going back looks and
 * feels the same everywhere in the app.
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
        "group mb-4 inline-flex min-h-11 items-center gap-2.5 rounded-full border border-brand-100 bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold text-foreground shadow-[0_1px_2px_rgb(10_43_67/0.05),0_6px_16px_-8px_rgb(10_43_67/0.25)] outline-none transition-all duration-200 hover:-translate-y-px hover:border-brand-300 hover:text-brand-700 hover:shadow-[0_2px_4px_rgb(10_43_67/0.06),0_10px_22px_-8px_rgb(10_43_67/0.35)] focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.98] dark:border-brand-900 dark:hover:border-brand-700 dark:hover:text-brand-300",
        className,
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm transition-transform duration-200 group-hover:-translate-x-0.5 dark:from-brand-600 dark:to-brand-800">
        <ArrowLeft className="size-4" aria-hidden="true" strokeWidth={2.5} />
      </span>
      {label}
    </Link>
  );
}
