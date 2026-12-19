import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * The one professional hub/menu row (owner, 2026-12-17: compact
 * cards everywhere, no description paragraphs): icon in a tinted
 * square, title only, optional short value/badge, chevron. Used by
 * the Settings hub, Settings → Manage, Reports and Directory so
 * every navigation card in the app looks the same. Richer finish
 * (owner, 2026-12-19): gradient icon square with a soft ring, the
 * chevron in a muted circle that fills brand on hover.
 */
export function HubLinkCard({
  href,
  icon: Icon,
  iconClassName,
  title,
  value,
  variant = "default",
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
  className?: string;
}) {
  const featured = variant === "featured";
  return (
    <Link
      href={href}
      className={cn(
        "group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
        className,
      )}
    >
      <Card
        className={cn(
          "h-full transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg active:translate-y-0",
          featured &&
            "border-brand-300 bg-gradient-to-b from-brand-50 via-background to-brand-50/60 dark:border-brand-800",
        )}
      >
        <CardContent className="flex h-full items-center gap-3.5 p-4">
          <span
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
              featured
                ? "bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm ring-brand-700/40 dark:from-brand-500 dark:to-brand-700"
                : "bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-brand-100 dark:from-brand-950/80 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900",
            )}
          >
            <Icon className={iconClassName ?? "size-5"} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">
            {title}
          </span>
          {value != null ? (
            <span
              className={cn(
                "max-w-32 shrink-0 truncate rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ring-1 ring-inset",
                featured
                  ? "bg-brand-700 text-white ring-brand-700/40 dark:bg-brand-600"
                  : "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900",
              )}
            >
              {value}
            </span>
          ) : null}
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-all group-hover:bg-brand-700 group-hover:text-white dark:group-hover:bg-brand-600">
            <ChevronRight className="size-4" aria-hidden="true" />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}
