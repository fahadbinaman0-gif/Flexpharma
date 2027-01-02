"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * PremiumSelect — native select, premium box (owner, 2026-12-31:
 * "ager tai koro, design o sundor koro"). The custom bottom-sheet
 * picker from 2026-12-30 is gone; tapping opens the phone's own
 * native select sheet again, while the closed box keeps the premium
 * look: big rounded surface, soft shadow, gradient chevron tile.
 * Drop-in: same <option> children, id, name, value/defaultValue,
 * onChange/onBlur and react-hook-form register() spread — the ref
 * now lands on the real <select>, so RHF defaults/setValue/reset
 * and GET-form submission work natively. Light + dark: color-scheme
 * makes the native sheet follow the app theme.
 */

export type PremiumSelectProps = {
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  onBlur?: React.FocusEventHandler<HTMLSelectElement>;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  children?: ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  // react-hook-form register() ref (lands on the native select).
  ref?: React.Ref<HTMLSelectElement>;
};

export function PremiumSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  required,
  className,
  children,
  ref,
  ...aria
}: PremiumSelectProps) {
  // Preserve layout hints from the old native class list (widths,
  // heights, margins); the premium surface itself is ours.
  const layoutClass = (className ?? "")
    .split(/\s+/)
    .filter((c) =>
      /^(w-|sm:w-|md:w-|lg:w-|max-w-|min-w-|flex-1|shrink|mt-|mb-|h-9|h-10|h-11|h-12)/.test(c),
    )
    .join(" ");

  return (
    <span
      className={cn(
        "relative block min-w-0",
        layoutClass.includes("w-") ? "" : "w-full",
        layoutClass,
      )}
    >
      <select
        ref={ref}
        id={id}
        name={name}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        required={required}
        aria-label={aria["aria-label"]}
        aria-invalid={aria["aria-invalid"]}
        className={cn(
          "h-12 w-full min-w-0 cursor-pointer touch-manipulation appearance-none truncate rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 py-2 pl-3.5 pr-12 text-[15px] font-medium text-slate-800 shadow-[0_10px_24px_-18px_rgb(10_43_67/0.5),inset_0_1px_0_rgb(255_255_255/0.9)] outline-none transition [color-scheme:light] hover:border-teal-300 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:from-white/10 dark:to-white/5 dark:text-white dark:shadow-none dark:[color-scheme:dark] dark:hover:border-teal-500/50 [&>option]:bg-white [&>option]:text-slate-800 dark:[&>option]:bg-slate-900 dark:[&>option]:text-white",
          layoutClass.match(/\bh-(9|10|11|12)\b/)?.[0],
          aria["aria-invalid"] === true || aria["aria-invalid"] === "true"
            ? "border-destructive/60 dark:border-destructive/60"
            : "",
        )}
      >
        {children}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg bg-gradient-to-br from-teal-600 to-emerald-500 text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)]"
      >
        <ChevronDown className="size-4" />
      </span>
    </span>
  );
}
