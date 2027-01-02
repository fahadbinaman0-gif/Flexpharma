import type { ComponentType, ReactNode } from "react";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  saveBarButtonClass,
  stickySaveBarClass,
} from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";

/**
 * Shared professional Settings building blocks (owner, 2026-12-18:
 * every section inside every Settings card professional, matching
 * the hub rows / Preferences / Subscription style): a section card
 * with an icon in a tinted square + short title, and a sticky save
 * bar so saving never needs a scroll to the bottom.
 */
export function SettingsSectionCard({
  icon: Icon,
  title,
  children,
  className,
  tone,
}: {
  icon: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  title: string;
  children: ReactNode;
  className?: string;
  /** Optional gradient classes for a premium coloured icon tile. */
  tone?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="p-4 sm:p-5">
        <h2 className="mb-3.5 flex min-w-0 items-center gap-3 text-[15px] font-semibold">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300",
              tone &&
                `bg-gradient-to-br text-white shadow-[0_10px_20px_-10px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)] dark:text-white ${tone}`,
            )}
          >
            <Icon className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 break-words">{title}</span>
        </h2>
        {children}
      </CardContent>
    </Card>
  );
}

/** Label + control + error, the one field shape on Settings forms. */
export function SettingsField({
  label,
  htmlFor,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Read-only value row (email, role) — label left, value right. */
export function SettingsReadOnlyRow({
  label,
  value,
  badge,
}: {
  label: string;
  value: string;
  badge?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      {badge ? (
        <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          {value}
        </span>
      ) : (
        <span className="min-w-0 truncate text-right text-sm font-medium">
          {value}
        </span>
      )}
    </div>
  );
}

/**
 * Sticky save bar for Settings forms: status (error / saved) on the
 * left, Save on the right, always visible while scrolling — the
 * same floating bar as shelf / stock take / purchase.
 */
export function SettingsSaveBar({
  pending,
  saveLabel,
  savingLabel,
  error,
  savedLabel,
}: {
  pending: boolean;
  saveLabel: string;
  savingLabel: string;
  error?: string | null;
  savedLabel?: string | null;
}) {
  return (
    <div className={cn(stickySaveBarClass, "mt-1 flex items-center gap-3 pl-3")}>
      <span className="min-w-0 flex-1 text-sm">
        {error ? (
          <span role="alert" className="inline-flex max-w-full items-start gap-1.5 rounded-[18px] bg-red-50 px-3 py-2 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
            <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{error}</span>
          </span>
        ) : savedLabel ? (
          <span role="status" className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{savedLabel}</span>
          </span>
        ) : (
          <span className="ml-1 block size-2 rounded-full bg-teal-500/70" aria-hidden="true" />
        )}
      </span>
      <Button type="submit" disabled={pending} className={saveBarButtonClass}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {pending ? savingLabel : saveLabel}
      </Button>
    </div>
  );
}
