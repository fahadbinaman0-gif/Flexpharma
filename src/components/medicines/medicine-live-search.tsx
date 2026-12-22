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
      tone: "bg-brand-50 text-brand-800 ring-brand-100 dark:bg-brand-950 dark:text-brand-100",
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
      <div className="relative mb-3">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.inventory.searchPlaceholder}
          aria-label={t.inventory.searchPlaceholder}
          className="h-11 pl-9 pr-9"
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
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition active:scale-[0.98] ${chip.tone} ${
              filter === chip.key
                ? "ring-2 ring-brand-600 dark:ring-brand-300"
                : "opacity-80 hover:opacity-100"
            }`}
          >
            {chip.label}
            <span className="rounded-full bg-background/70 px-1.5 py-px text-[11px] font-bold">
              {counts[chip.key]}
            </span>
          </button>
        ))}
      </div>

      <p className="mb-2 text-xs text-muted-foreground">
        {t.inventory.medicinesCount.replace("{n}", String(filtered.length))}
      </p>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950">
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
        <Card className="overflow-hidden">
          <ul className="divide-y">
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
                    className="flex min-h-[68px] items-center gap-1.5 px-2 py-2 transition hover:bg-brand-50 active:bg-brand-100 dark:hover:bg-brand-950/60"
                  >
                    <span className="flex w-11 shrink-0 flex-col items-center gap-0.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950">
                        <FormIcon className="size-5" aria-hidden="true" />
                      </span>
                      {formLabel ? (
                        <span className="line-clamp-2 w-full break-words text-center text-[9px] leading-[1.05] text-muted-foreground">
                          {formLabel}
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words leading-tight">
                        <span className="text-sm font-semibold">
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
                    <span className="flex w-[92px] shrink-0 flex-col items-end gap-0.5 text-right">
                      {unitPrice !== null ? (
                        <span className="max-w-full truncate whitespace-nowrap rounded-full bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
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
                      <span className="text-[11px] leading-tight text-muted-foreground">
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
        </Card>
      )}

      {canManage ? <DemoBox demoCount={demoCount} /> : null}
    </div>
  );
}
