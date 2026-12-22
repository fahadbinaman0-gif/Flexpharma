import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * KPI card — one headline figure with an icon, an optional
 * month-over-month trend badge, and a muted sub-line. The trend is
 * null when there is no previous value to compare against (a new
 * pharmacy's first sale is not "+infinity %"). With href, the whole
 * card is a link (user, 2026-12-08: the dashboard low-stock card
 * opens the low-stock list).
 */
export function KpiCard({
  icon: Icon,
  label,
  value,
  trend,
  trendLabel,
  subtext,
  danger = false,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  trend: number | null;
  trendLabel?: string;
  subtext: string;
  danger?: boolean;
  href?: string;
}) {
  // Amounts must never spill out of the (narrow, 6-across) card:
  // step the figure size down as the formatted value grows
  // (user photo 2026-12-16: ৳10,805.00 already touched the edge).
  const valueSize =
    value.length <= 8
      ? "text-2xl"
      : value.length <= 11
        ? "text-xl"
        : value.length <= 14
          ? "text-lg"
          : "text-base";
  const card = (
    <Card
      className={cn(
        "min-w-0",
        href && "h-full transition-shadow hover:shadow-md",
      )}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-4 pb-1.5 sm:p-6 sm:pb-2">
        <span className="min-w-0 text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
          {label}
        </span>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 sm:size-8">
          <Icon className="size-3.5 sm:size-4" />
        </span>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        <p
          className={cn(
            "font-bold tracking-tight tabular-nums",
            valueSize,
            danger && "text-red-600 dark:text-red-400",
          )}
        >
          {value}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {trend !== null && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
                trend >= 0
                  ? "bg-brand-50 text-brand-700"
                  : "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
              )}
            >
              {trend >= 0 ? (
                <ArrowUpRight className="size-3" />
              ) : (
                <ArrowDownRight className="size-3" />
              )}
              {trend >= 0 ? "+" : ""}
              {trend.toFixed(1)}%
            </span>
          )}
          {trendLabel ? (
            <>
              <span>{trendLabel}</span>
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          <span>{subtext}</span>
        </p>
      </CardContent>
    </Card>
  );
  if (!href) return card;
  return (
    <Link
      href={href}
      aria-label={label}
      className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
    >
      {card}
    </Link>
  );
}
