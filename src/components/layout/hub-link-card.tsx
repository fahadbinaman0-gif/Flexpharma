import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type HubCardTone =
  | "brand"
  | "teal"
  | "violet"
  | "amber"
  | "blue"
  | "rose"
  | "emerald";

const TONE_ICON: Record<HubCardTone, string> = {
  brand:
    "from-brand-500 to-brand-700 shadow-brand-600/30 ring-brand-400/40",
  teal: "from-[#0d9488] to-[#0f766e] shadow-teal-700/25 ring-teal-200/60",
  violet:
    "from-[#7c6bd9] to-[#5b4bc4] shadow-violet-700/25 ring-violet-200/60",
  amber:
    "from-[#e8a13a] to-[#d97706] shadow-amber-700/25 ring-amber-200/70",
  blue: "from-[#2f8fd0] to-[#1d6fb8] shadow-sky-700/25 ring-sky-200/60",
  rose: "from-[#e05a7a] to-[#c93a5e] shadow-rose-700/25 ring-rose-200/60",
  emerald:
    "from-[#1a9e7a] to-[#0e7a5f] shadow-emerald-700/25 ring-emerald-200/60",
};

const TONE_GLOW: Record<HubCardTone, string> = {
  brand: "bg-brand-100/70 dark:bg-brand-500/10",
  teal: "bg-teal-100/50 dark:bg-teal-500/10",
  violet: "bg-violet-100/50 dark:bg-violet-500/10",
  amber: "bg-amber-100/60 dark:bg-amber-500/10",
  blue: "bg-sky-100/50 dark:bg-sky-500/10",
  rose: "bg-rose-100/50 dark:bg-rose-500/10",
  emerald: "bg-emerald-100/50 dark:bg-emerald-500/10",
};

/**
 * The one professional hub/menu row (owner, 2026-12-17: compact
 * cards everywhere, no description paragraphs): icon in a tinted
 * square, title only, optional short value/badge, chevron. Used by
 * the Settings hub, Settings → Manage, Reports and Directory so
 * every navigation card in the app looks the same. Richer finish
 * (owner, 2026-12-19): gradient icon square with a soft ring, the
 * chevron in a muted circle that fills brand on hover.
 *
 * Premium finish (owner, 2026-12-28, Settings hub): a solid
 * gradient icon tile in a per-card tone, a soft colour glow in
 * the corner and a deeper shadow; the featured card becomes a
 * dark navy-to-teal panel with white text and a glass pill.
 * Opt-in per card so other hubs keep their current look.
 */
export function HubLinkCard({
  href,
  icon: Icon,
  iconClassName,
  title,
  value,
  variant = "default",
  tone = "brand",
  premium = false,
  className,
}: {
  href: string;
  icon: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  /** Text-size class for a text mark icon (LanguageMark); lucide
   * icons use size-5. */
  iconClassName?: string;
  title: string;
  /** Short data only (a count or badge) — never a description. */
  value?: ReactNode;
  /** Featured = the one recommended choice: brand tint, solid
   * icon square and badge, so it stands out from plain rows. */
  variant?: "default" | "featured";
  /** Premium icon-tile colour (Settings hub). */
  tone?: HubCardTone;
  /** Premium finish — Settings hub cards (owner, 2026-12-28). */
  premium?: boolean;
  className?: string;
}) {
  const featured = variant === "featured";
  const premiumFeatured = premium && featured;
  return (
    <Link
      href={href}
      className={cn(
        "group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
        premium && "rounded-[1.4rem] active:scale-[0.99]",
        className,
      )}
    >
      <Card
        className={cn(
          "h-full transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg active:translate-y-0",
          featured &&
            "border-brand-300 bg-gradient-to-b from-brand-50 via-background to-brand-50/60 dark:border-brand-800",
          premium &&
            "relative overflow-hidden rounded-[1.25rem] border-slate-200/70 bg-gradient-to-br from-white via-white to-[#f4f8fb] shadow-[0_10px_28px_-14px_rgb(10_43_67/0.28),0_2px_6px_-2px_rgb(10_43_67/0.10),inset_0_1px_0_#ffffff] hover:border-brand-200 hover:shadow-[0_16px_36px_-16px_rgb(10_43_67/0.36),0_3px_8px_-2px_rgb(10_43_67/0.12)] dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/60",
          premiumFeatured &&
            "border-transparent bg-[linear-gradient(120deg,#06283d_0%,#0b5578_48%,#0d7a6e_105%)] text-white shadow-[0_22px_44px_-18px_rgb(6_40_61/0.70),inset_0_1px_0_rgb(255_255_255/0.18)] hover:border-transparent dark:border-transparent dark:from-transparent",
        )}
      >
        {premium ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute -right-10 -top-14 size-32 rounded-full blur-2xl",
                premiumFeatured ? "bg-teal-300/25" : TONE_GLOW[tone],
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-y-0 right-0 w-28 opacity-60 [background-image:radial-gradient(circle,rgb(13_98_143/0.14)_1px,transparent_1.4px)] [background-size:11px_11px] [mask-image:linear-gradient(to_left,black,transparent)]",
                premiumFeatured &&
                  "opacity-70 [background-image:radial-gradient(circle,rgb(255_255_255/0.22)_1px,transparent_1.4px)]",
              )}
            />
            {premiumFeatured ? (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-20 right-20 size-40 rounded-full border border-white/10"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                />
              </>
            ) : null}
          </>
        ) : null}
        <CardContent
          className={cn(
            "relative flex h-full items-center gap-3.5 p-4",
            premium && "gap-3.5 p-4",
            premiumFeatured && "gap-4 px-5 py-5",
          )}
        >
          <span
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
              premium
                ? cn(
                    "size-11 rounded-[0.9rem] bg-gradient-to-br text-white shadow-lg ring-1 [box-shadow:inset_0_1px_0_rgb(255_255_255/0.35),0_8px_16px_-8px_rgb(10_43_67/0.55)] dark:text-white",
                    TONE_ICON[tone],
                  )
                : featured
                  ? "bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm ring-brand-700/40 dark:from-brand-500 dark:to-brand-700"
                  : "bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-brand-100 dark:from-brand-950/50 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900",
              premiumFeatured &&
                "bg-white/15 shadow-none ring-white/25 backdrop-blur-sm",
            )}
          >
            <Icon className={iconClassName ?? "size-5"} aria-hidden="true" />
          </span>
          {premiumFeatured ? (
            <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
              <span className="max-w-full truncate text-[17px] font-bold leading-tight tracking-[-0.02em] text-white">
                {title}
              </span>
              {value != null ? (
                <span className="max-w-full truncate rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold leading-none text-[#0b5578] shadow-[0_4px_12px_-4px_rgb(0_0_0/0.35)] ring-1 ring-inset ring-white/70">
                  {value}
                </span>
              ) : null}
            </span>
          ) : (
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug",
                premium &&
                  "font-[650] tracking-[-0.015em] text-slate-800 dark:text-slate-100",
              )}
            >
              {title}
            </span>
          )}
          {value != null && !premiumFeatured ? (
            <span
              className={cn(
                "max-w-32 shrink-0 truncate rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ring-1 ring-inset",
                featured
                  ? "bg-brand-700 text-white ring-brand-700/40 dark:bg-brand-600"
                  : "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900",
                premiumFeatured &&
                  "bg-white/95 px-3 py-1.5 text-[13px] font-bold text-[#0b5578] shadow-[0_4px_12px_-4px_rgb(0_0_0/0.35)] ring-white/70 dark:bg-white/95 dark:text-[#0b5578]",
              )}
            >
              {value}
            </span>
          ) : null}
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-all group-hover:bg-brand-700 group-hover:text-white dark:group-hover:bg-brand-600",
              premium &&
                "size-7 bg-slate-50/90 text-slate-400 ring-1 ring-inset ring-slate-200/70 dark:bg-white/5 dark:text-brand-200 dark:ring-white/10",
              premiumFeatured &&
                "bg-white/15 text-white ring-white/20 group-hover:bg-white group-hover:text-brand-800 dark:bg-white/15 dark:ring-white/20",
            )}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}
