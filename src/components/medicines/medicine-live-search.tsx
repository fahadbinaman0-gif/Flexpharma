"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronRight,
  Pill,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PREMIUM_CARD,
  PREMIUM_ICON_TILE,
  PREMIUM_PRICE_PILL,
  PREMIUM_SEARCH,
} from "@/components/inventory/premium-styles";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DemoBox } from "@/components/inventory/demo-box";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineMatchesQuery, medicineSearchRank } from "@/lib/search";
import {
  shortCompanyName,
  shortDosageFormLabel,
  splitMedicineDisplayName,
} from "@/lib/medicine-labels";
import { piecesPerStrip, stripPrice } from "@/lib/strip-pricing";
import { formatBDTCompact } from "@/lib/money";
import { formatMonthYearBD } from "@/lib/dates";
import type {
  MedicineStockStatus,
  MedicineStockSummary,
} from "@/lib/medicine-stock-summary";
import type { MedicineRow } from "@/lib/supabase/database.types";

type Filter = "all" | "low" | "out" | "expired" | "expiring";

/**
 * Medicines list with live search + professional compact rows
 * (owner 2026-12-20): summary chips double as filters (all /
 * low / out / expired / expiring), each row carries icon+form,
 * brand+strength, generic, short company, strip/piece price,
 * stock and nearest expiry — the same shape as the POS rows.
 * Search stays instant in the browser over the loaded list.
 */
export function MedicineLiveSearch({
  initialMedicines,
  initialQuery,
  demoCount,
  canManage,
  stockSummaries,
}: {
  initialMedicines: MedicineRow[];
  initialQuery: string;
  demoCount: number;
  canManage: boolean;
  stockSummaries: Record<string, MedicineStockSummary>;
}) {
  const { t, locale } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>("all");

  const counts = useMemo(() => {
    const result: Record<Filter, number> = {
      all: initialMedicines.length,
      low: 0,
      out: 0,
      expired: 0,
      expiring: 0,
    };
    for (const medicine of initialMedicines) {
      const status = stockSummaries[medicine.id]?.status;
      if (status && status !== "ok") result[status] += 1;
    }
    return result;
  }, [initialMedicines, stockSummaries]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const byFilter =
      filter === "all"
        ? initialMedicines
        : initialMedicines.filter(
            (medicine) => stockSummaries[medicine.id]?.status === filter,
          );
    if (q === "") return byFilter;
    return byFilter
      .filter((medicine) =>
        medicineMatchesQuery(
          [
            medicine.brand_name,
            medicine.generic_name,
            medicine.strength,
            medicine.dosage_form,
            medicine.manufacturer,
            medicine.barcode,
          ],
          q,
        ),
      )
      .sort((a, b) => {
        const rank =
          medicineSearchRank(a.brand_name, a.generic_name, q) -
          medicineSearchRank(b.brand_name, b.generic_name, q);
        return rank !== 0
          ? rank
          : a.brand_name.localeCompare(b.brand_name);
      });
  }, [initialMedicines, query, filter, stockSummaries]);

  const chips: { key: Filter; label: string; tone: string }[] = [
    {
      key: "all",
      label: t.inventory.allMedicines,
      tone: "bg-brand-50 text-brand-800 ring-brand-100 dark:bg-brand-950 dark:text-teal-100",
    },
    {
      key: "low",
      label: t.inventory.lowStock,
      tone: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200",
    },
    {
      key: "out",
      label: t.inventory.outOfStock,
      tone: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-200",
    },
    {
      key: "expired",
      label: t.inventory.expired,
      tone: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-200",
    },
    {
      key: "expiring",
      label: t.inventory.expiringSoon,
      tone: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200",
    },
  ];

  function statusChip(status: MedicineStockStatus) {
    if (status === "ok") return null;
    const label =
      status === "low"
        ? t.inventory.lowStock
        : status === "out"
          ? t.inventory.outOfStock
          : status === "expired"
            ? t.inventory.expired
            : t.inventory.expiringSoon;
    const tone =
      status === "low" || status === "expiring"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
        : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200";
    return (
      <span
        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10px] font-semibold leading-tight ${tone}`}
      >
        <AlertTriangle className="size-3" aria-hidden="true" />
        {label}
      </span>
    );
  }

  return (
    <div>
      <div className="relative mb-3 min-w-0">
        <span className="pointer-events-none absolute left-2 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d9488] to-[#0b5578] text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7)]">
          <Search className="size-4" aria-hidden="true" />
        </span>
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.inventory.searchPlaceholder}
          aria-label={t.inventory.searchPlaceholder}
          className={PREMIUM_SEARCH}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t.inventory.clearSearch}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setFilter(chip.key)}
            aria-pressed={filter === chip.key}
            className={`flex shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-sm ring-1 ring-inset transition active:scale-[0.98] ${
              filter === chip.key
                ? "bg-gradient-to-r from-[#0b5578] to-[#0d7a6e] text-white ring-transparent shadow-[0_10px_20px_-10px_rgb(6_40_61/0.7)]"
                : `${chip.tone} opacity-90 hover:opacity-100`
            }`}
          >
            {chip.label}
            <span
              className={`rounded-full px-1.5 py-px text-[11px] font-bold tabular-nums ${
                filter === chip.key
                  ? "bg-white/25 text-white"
                  : "bg-background/70"
              }`}
            >
              {counts[chip.key]}
            </span>
          </button>
        ))}
      </div>

      <p className="mb-2 px-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
        {t.inventory.medicinesCount.replace("{n}", String(filtered.length))}
      </p>

      {filtered.length === 0 ? (
        <Card className={PREMIUM_CARD}>
          <CardContent className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <span className={`${PREMIUM_ICON_TILE} size-12 rounded-2xl`}>
              <Pill className="size-6" aria-hidden="true" />
            </span>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {initialMedicines.length === 0
                ? t.inventory.noMedicines
                : t.inventory.noSearchResults}
            </p>
            {initialMedicines.length === 0 && canManage ? (
              <Button asChild>
                <Link href="/medicines/new">
                  <Plus className="size-4" aria-hidden="true" />{" "}
                  {t.inventory.addMedicine}
                </Link>
              </Button>
            ) : initialMedicines.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                {t.inventory.clearSearch}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <ul className="flex min-w-0 flex-col gap-2">
            {filtered.map((medicine) => {
              const summary = stockSummaries[medicine.id];
              const display = splitMedicineDisplayName(
                medicine.brand_name,
                medicine.strength,
              );
              const company = shortCompanyName(medicine.manufacturer);
              const FormIcon = dosageFormIcon(medicine.dosage_form);
              const formLabel = shortDosageFormLabel(medicine.dosage_form);
              const pieces = piecesPerStrip(medicine.pack_size);
              const unitPrice = summary?.unitPrice ?? null;
              return (
                <li key={medicine.id}>
                  <Link
                    href={`/medicines/${medicine.id}`}
                    className={`${PREMIUM_CARD} flex min-h-[72px] min-w-0 items-center gap-2 px-2.5 py-2.5 transition hover:shadow-[0_16px_34px_-16px_rgb(10_43_67/0.45)] active:scale-[0.995]`}
                  >
                    <span className="flex w-12 shrink-0 flex-col items-center gap-1">
                      <span className={`${PREMIUM_ICON_TILE} size-9`}>
                        <FormIcon className="size-5" aria-hidden="true" />
                      </span>
                      {formLabel ? (
                        <span className="whitespace-nowrap text-center text-[9px] font-medium leading-[1.05] text-muted-foreground">
                          {formLabel}
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words leading-tight">
                        <span className="text-[15px] font-bold tracking-tight">
                          {display.name}
                        </span>
                        {display.strength ? (
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {" "}
                            {display.strength}
                          </span>
                        ) : null}
                        {medicine.data_source === "demo" ? (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            DEMO
                          </span>
                        ) : null}
                      </span>
                      {medicine.generic_name ? (
                        <span className="block truncate text-xs leading-tight text-muted-foreground">
                          {medicine.generic_name}
                        </span>
                      ) : null}
                      {company ? (
                        <span className="block truncate text-xs leading-tight text-muted-foreground">
                          {company}
                        </span>
                      ) : null}
                      {summary ? (
                        <span className="mt-0.5 block">
                          {statusChip(summary.status)}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex w-[94px] shrink-0 flex-col items-end gap-0.5 text-right">
                      {unitPrice !== null ? (
                        <span className={PREMIUM_PRICE_PILL}>
                          {pieces
                            ? `${formatBDTCompact(stripPrice(unitPrice, pieces), locale)}/${t.pos.strip}`
                            : formatBDTCompact(unitPrice, locale)}
                        </span>
                      ) : null}
                      {unitPrice !== null && pieces ? (
                        <span className="text-[11px] leading-tight text-muted-foreground">
                          {`${formatBDTCompact(unitPrice, locale)}/${t.pos.piece}`}
                        </span>
                      ) : null}
                      <span className="text-[11px] font-semibold leading-tight tabular-nums text-slate-600 dark:text-slate-300">
                        {t.pos.inStock.replace(
                          "{n}",
                          String(summary?.stock ?? 0),
                        )}
                      </span>
                      {summary?.nearestExpiry ? (
                        <span className="text-[11px] leading-tight text-muted-foreground">
                          {t.pos.expLine.replace(
                            "{date}",
                            formatMonthYearBD(summary.nearestExpiry, locale),
                          )}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
        </ul>
      )}

      {canManage ? <DemoBox demoCount={demoCount} /> : null}
    </div>
  );
}
