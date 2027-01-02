"use client";

import Link from "next/link";
import { createElement, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import {
  shortCompanyName,
  shortDosageFormLabel,
  splitMedicineDisplayName,
} from "@/lib/medicine-labels";
import { formatBDTCompact } from "@/lib/money";
import type { Locale } from "@/lib/i18n/dictionary";

/**
 * One compact catalog medicine row (owner 2026-12-20), the same
 * shape as the POS / Medicines rows: dosage-form icon tile with its
 * short label, brand with the strength printed once beside it,
 * generic and short company below, reference price as a chip on
 * the right. Used by the Directory search dropdown, the catalog
 * live search and the Directory brand / generic variant lists, so
 * a catalog medicine reads the same everywhere. `actions` (Add /
 * Add stock) render in a tidy row under the info when present.
 */
export function CatalogMedicineRow({
  href,
  brandName,
  strength,
  genericName,
  manufacturer,
  dosageForm,
  retailPrice,
  locale,
  meta,
  actions,
  active,
  onClick,
  onMouseEnter,
  ariaSelected,
}: {
  href: string;
  brandName: string;
  strength: string | null;
  genericName: string | null;
  manufacturer: string | null;
  dosageForm: string | null;
  retailPrice: number | string | null;
  locale: Locale;
  /** Short extra line under the company (system, use-for…). */
  meta?: string | null;
  actions?: ReactNode;
  active?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  ariaSelected?: boolean;
}) {
  const display = splitMedicineDisplayName(brandName, strength);
  const company = shortCompanyName(manufacturer);
  const FormIcon = dosageFormIcon(dosageForm);
  const formLabel = shortDosageFormLabel(dosageForm);

  return (
    <div
      className={
        active ? "bg-brand-50 dark:bg-brand-950/60" : undefined
      }
    >
      <Link
        href={href}
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        aria-selected={ariaSelected}
        className="flex min-h-[64px] items-center gap-1.5 px-2 py-2 transition hover:bg-brand-50 active:bg-brand-100 dark:hover:bg-brand-950/60"
      >
        <span className="flex w-11 shrink-0 flex-col items-center gap-0.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950">
            {createElement(FormIcon, { className: "size-5", "aria-hidden": true })}
          </span>
          {formLabel ? (
            <span className="line-clamp-2 w-full break-words text-center text-[9px] leading-[1.05] text-muted-foreground">
              {formLabel}
            </span>
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words leading-tight">
            <span className="text-sm font-semibold">{display.name}</span>
            {display.strength ? (
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {" "}
                {display.strength}
              </span>
            ) : null}
          </span>
          {genericName ? (
            <span className="block truncate text-xs leading-tight text-muted-foreground">
              {genericName}
            </span>
          ) : null}
          {company ? (
            <span className="block truncate text-xs leading-tight text-muted-foreground">
              {company}
            </span>
          ) : null}
          {meta ? (
            <span className="block truncate text-[11px] leading-tight text-muted-foreground">
              {meta}
            </span>
          ) : null}
        </span>
        {retailPrice !== null && retailPrice !== undefined ? (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
            {formatBDTCompact(Number(retailPrice), locale)}
          </span>
        ) : null}
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </Link>
      {actions ? (
        <div className="flex flex-wrap items-center justify-end gap-2 px-2 pb-2 pl-[52px]">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One compact Directory browse row (brands / generics / companies /
 * dosage forms): icon tile, name, short subtitle, count chip and
 * chevron — replaces the wide tables that squeezed on a phone.
 */
export function DirectoryListRow({
  href,
  icon,
  title,
  subtitle,
  value,
}: {
  href: string;
  /**
   * Rendered icon element, NOT the icon component: this file is a
   * Client Component and the Directory pages are Server Components —
   * passing a function across that boundary crashes the page in
   * production ("Functions cannot be passed directly to Client
   * Components", owner report 2027-01-01, /directory/forms +
   * /directory/companies). Callers pass <Pill className="size-5" />.
   */
  icon: ReactNode;
  title: string;
  subtitle?: string | null;
  value?: string | null;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-[56px] items-center gap-2.5 px-3 py-2 transition hover:bg-brand-50 active:bg-brand-100 dark:hover:bg-brand-950/60"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-tight">
          {title}
        </span>
        {subtitle ? (
          <span className="block truncate text-xs leading-tight text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </span>
      {value ? (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
          {value}
        </span>
      ) : null}
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </Link>
  );
}
