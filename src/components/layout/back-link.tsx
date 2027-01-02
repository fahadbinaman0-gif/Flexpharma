"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { canGoBackTo } from "@/components/layout/nav-history";
import { cn } from "@/lib/utils";

/**
 * The one back button app-wide (owner, 2026-12-31): circular
 * arrow-only button — white circle with a dark arrow in light
 * theme, navy circle with a white arrow in dark theme. The
 * destination label stays as the accessible name / tooltip.
 *
 * Fast (owner, 2026-12-31: back felt slow): when the previous
 * in-app page is exactly this button's target, the tap uses
 * browser history — that page returns instantly from the client
 * cache with its scroll position, no server round trip. Any
 * other case (deep link, new tab, different previous page) is a
 * normal link with prefetch={true} downloading the full
 * destination route before the tap. Either way the arrow swaps
 * to a spinner in the same fixed-size circle the moment it is
 * tapped — no dead-feeling lag, no layout shift. Press feel is
 * transform-only so it stays smooth on low-end phones.
 * 48px phone tap target.
 */
function BackArrow({ spinning }: { spinning: boolean }) {
  const { pending } = useLinkStatus();
  return pending || spinning ? (
    <LoaderCircle
      className="size-5 animate-spin"
      aria-hidden="true"
      strokeWidth={2.25}
    />
  ) : (
    <ArrowLeft className="size-5" aria-hidden="true" strokeWidth={2.25} />
  );
}

export function BackLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [spinning, setSpinning] = useState(false);
  return (
    <Link
      href={href}
      prefetch={true}
      onClick={(event) => {
        // Let modified clicks (new tab etc.) behave normally.
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        setSpinning(true);
        if (canGoBackTo(href)) {
          event.preventDefault();
          router.back();
        }
      }}
      aria-label={label}
      title={label}
      className={cn(
        "mb-4 inline-flex size-12 shrink-0 touch-manipulation select-none items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 shadow-[0_2px_10px_rgb(10_43_67/0.08),0_10px_24px_-12px_rgb(10_43_67/0.35)] outline-none transition-transform duration-150 [-webkit-tap-highlight-color:transparent] hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:shadow-[0_10px_24px_-12px_rgb(0_0_0/0.7)] dark:hover:border-slate-600",
        className,
      )}
    >
      <BackArrow spinning={spinning} />
    </Link>
  );
}
