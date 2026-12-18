import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/**
 * The one professional hub/menu row (owner, 2026-12-17: compact
 * cards everywhere, no description paragraphs): icon in a tinted
 * square, title only, optional short value/badge, chevron. Used by
 * the Settings hub, Settings → Manage, Reports and Directory so
 * every navigation card in the app looks the same.
 */
export function HubLinkCard({
  href,
  icon: Icon,
  iconClassName,
  title,
  value,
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
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
    >
      <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg active:translate-y-0">
        <CardContent className="flex items-center gap-3.5 p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            <Icon className={iconClassName ?? "size-5"} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
            {title}
          </span>
          {value != null ? (
            <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium tabular-nums text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              {value}
            </span>
          ) : null}
          <ChevronRight
            className="size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </CardContent>
      </Card>
    </Link>
  );
}
