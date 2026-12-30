"use client";

import Link, { useLinkStatus } from "next/link";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one premium back button (owner, 2026-12-19; v2
 * 2026-12-29): layered gradient pill — soft teal-to-white
 * surface, gradient hairline edge, top shine, squircle
 * teal-to-navy arrow tile with a glass highlight and a
 * soft colour glow behind it. 48px phone tap target,
 * same everywhere in the app.
 *
 * Fast: prefetch={true} downloads the full destination route
 * (shell + data) before the tap, so going back is instant;
 * if the network is still catching up, the arrow swaps to a
 * spinner in the same fixed-size tile the moment it is
 * tapped — no dead-feeling lag, no layout shift. Press feel
 * is transform-only (no shadow repaint) so it stays smooth
 * on low-end phones.
 */
function BackArrow() {
  const { pending } = useLinkStatus();
  return (
    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-br from-teal-400 via-brand-600 to-brand-800 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.45),inset_0_-6px_10px_-6px_rgb(4_47_46/0.55),0_6px_14px_-6px_rgb(13_148_136/0.65)] ring-1 ring-white/25 transition-transform duration-200 group-hover:-translate-x-0.5 dark:from-teal-500 dark:via-brand-700 dark:to-brand-900">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 top-1 h-2.5 rounded-full bg-gradient-to-b from-white/35 to-transparent"
      />
      {pending ? (
        <LoaderCircle
          className="relative size-[18px] animate-spin"
          aria-hidden="true"
          strokeWidth={2.5}
        />
      ) : (
        <ArrowLeft
          className="relative size-[18px]"
          aria-hidden="true"
          strokeWidth={2.5}
        />
      )}
    </span>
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
  return (
    <Link
      href={href}
      prefetch={true}
      className={cn(
        "group relative mb-4 inline-flex min-h-12 max-w-full touch-manipulation select-none items-center gap-3 overflow-hidden rounded-[18px] border border-teal-100 bg-gradient-to-br from-white via-white to-teal-50/80 py-1.5 pl-1.5 pr-5 text-sm font-bold tracking-tight text-slate-800 shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_1px_2px_rgb(10_43_67/0.05),0_12px_26px_-14px_rgb(10_43_67/0.45)] outline-none transition-transform duration-150 [-webkit-tap-highlight-color:transparent] hover:border-teal-200 hover:text-brand-800 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.97] dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/60 dark:text-slate-100 dark:hover:border-teal-800 dark:hover:text-teal-100",
        className,
      )}
    >
      {/* Soft teal glow bleeding from behind the arrow tile. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -left-4 top-1/2 size-16 -translate-y-1/2 rounded-full bg-teal-300/25 blur-xl dark:bg-teal-500/20"
      />
      {/* Hairline gradient edge along the top. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-teal-300/80 to-transparent"
      />
      <BackArrow />
      <span className="relative min-w-0 truncate">{label}</span>
      <span
        aria-hidden="true"
        className="relative size-1.5 shrink-0 rounded-full bg-gradient-to-br from-teal-400 to-brand-600 opacity-70"
      />
    </Link>
  );
}
