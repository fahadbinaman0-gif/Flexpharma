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
  const card = (
    <Card className={href ? "h-full transition-shadow hover:shadow-md" : undefined}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <Icon className="size-4" />
        </span>
      </CardHeader>
      <CardContent>
        <p
          className={cn(
            "text-2xl font-bold tracking-tight",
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
