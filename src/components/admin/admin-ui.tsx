import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ADMIN_STATE_LABEL,
  planLabel,
  type AdminDisplayState,
  type AdminFilter,
} from "@/lib/admin/display";

/**
 * Shared Developer Panel pieces (owner, 2026-12-19: professional +
 * improve) — the same compact finish as the rest of the app: tinted
 * icon squares, status pills with a dot, short labels, no tables on
 * phones, no long paragraphs.
 */

const STATE_STYLE: Record<AdminDisplayState, string> = {
  trial:
    "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900",
  active:
    "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900",
  grace:
    "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900",
  locked:
    "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900",
  none: "bg-muted text-muted-foreground ring-border",
};

const STATE_DOT: Record<AdminDisplayState, string> = {
  trial: "bg-sky-500",
  active: "bg-emerald-500",
  grace: "bg-amber-500",
  locked: "bg-red-500",
  none: "bg-muted-foreground",
};

export function AdminStatusPill({
  state,
  daysLeft,
}: {
  state: AdminDisplayState;
  daysLeft?: number | null;
}) {
  const suffix =
    state === "grace" && daysLeft != null
      ? ` · ${daysLeft}d left`
      : (state === "trial" || state === "active") && daysLeft != null
        ? ` · ${daysLeft}d`
        : "";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
        STATE_STYLE[state],
      )}
    >
      <span className={cn("size-1.5 rounded-full", STATE_DOT[state])} />
      {ADMIN_STATE_LABEL[state]}
      {suffix}
    </span>
  );
}

export function AdminPlanChip({ plan }: { plan: string | null }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900">
      {planLabel(plan)}
    </span>
  );
}

export function AdminStatCard({
  label,
  value,
  icon: Icon,
  href,
  alert = false,
}: {
  label: string;
  value: string;
  icon: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  href: string;
  /** Amber finish when the number needs action (pending/grace/locked). */
  alert?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group block h-full rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
    >
      <Card
        className={cn(
          "h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-md",
          alert
            ? "border-amber-300 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30"
            : "group-hover:border-brand-300",
        )}
      >
        <CardContent className="flex h-full items-center gap-2.5 p-3.5">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
              alert
                ? "bg-amber-100 text-amber-700 ring-amber-200 dark:bg-amber-900/60 dark:text-amber-300 dark:ring-amber-800"
                : "bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-brand-100 dark:from-brand-950/80 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900",
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block truncate font-bold leading-tight tracking-tight tabular-nums",
                value.length > 8 ? "text-base" : "text-[22px]",
              )}
            >
              {value}
            </span>
            <span className="block text-xs font-medium leading-tight text-muted-foreground">
              {label}
            </span>
          </span>
          <ChevronRight
            className="hidden size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-brand-700 sm:block"
            aria-hidden="true"
          />
        </CardContent>
      </Card>
    </Link>
  );
}

export function AdminSection({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="mt-6 first:mt-0">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">
        {title}
        {count != null ? (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold normal-case tracking-normal text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900">
            {count}
          </span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900">
          <CheckCircle2 className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">{children}</span>
      </CardContent>
    </Card>
  );
}

const ADMIN_FILTERS: { key: Exclude<AdminFilter, "none">; label: string }[] = [
  { key: "all", label: "All" },
  { key: "trial", label: "Trial" },
  { key: "active", label: "Active" },
  { key: "grace", label: "Grace" },
  { key: "locked", label: "Locked" },
];

/**
 * State filter bar (owner 2026-12-19): like the top nav, all five
 * filters visible at once on a phone in one segmented card — no
 * sideways scrolling, nothing cut off. Label over count on phone,
 * side by side on desktop; active segment gradient brand fill.
 */
export function AdminFilterBar({
  value,
  counts,
  onChange,
  label,
}: {
  value: AdminFilter;
  counts: Record<Exclude<AdminFilter, "none">, number>;
  onChange: (filter: AdminFilter) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="mt-3 grid grid-cols-5 gap-1 rounded-2xl border bg-card p-1 shadow-sm"
    >
      {ADMIN_FILTERS.map((item) => {
        const active = value === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            aria-pressed={active}
            aria-label={`${item.label}, ${counts[item.key]}`}
            className={cn(
              "flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold leading-tight transition active:scale-[0.97] sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-sm",
              active
                ? "bg-gradient-to-b from-brand-600 to-brand-950 text-white shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <span className="max-w-full truncate">{item.label}</span>
            <span
              aria-hidden="true"
              className={cn(
                "rounded-full px-1.5 py-px text-[10px] font-bold leading-tight tabular-nums ring-1 ring-inset sm:text-[11px]",
                active
                  ? "bg-white/15 text-white ring-white/25"
                  : item.key === "grace" || item.key === "locked"
                    ? counts[item.key] > 0
                      ? "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900"
                      : "bg-muted text-muted-foreground ring-border"
                    : "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900",
              )}
            >
              {counts[item.key]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
