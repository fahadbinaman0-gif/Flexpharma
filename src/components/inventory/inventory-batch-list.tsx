"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Package, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PREMIUM_CARD,
  PREMIUM_ICON_TILE,
  PREMIUM_PRICE_PILL,
  PREMIUM_SEARCH,
} from "@/components/inventory/premium-styles";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineMatchesQuery, medicineSearchRank } from "@/lib/search";
import {
  shortBatchNo,
  shortDosageFormLabel,
  splitMedicineDisplayName,
} from "@/lib/medicine-labels";
import { piecesPerStrip, stripPrice } from "@/lib/strip-pricing";
import { formatBDTCompact } from "@/lib/money";
import { formatMonthYearBD } from "@/lib/dates";
import type { StockStatus } from "@/lib/validation/inventory";

/**
 * One batch row for the Inventory list. Only selling-side fields
 * cross to the browser — purchase price (cost) never does, so the
 * Owner-only cost rule holds in the page payload too.
 */
export type InventoryBatchListRow = {
  id: string;
  medicineId: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  sellingPrice: number;
  minStock: number;
  brandName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  packSize: string | null;
  status: StockStatus;
  daysLeft: number;
  expiring: boolean;
};

export type InventoryFilter =
  | "all"
  | "attention"
  | "low_stock"
  | "out_of_stock"
  | "expired"
  | "expiring";

/**
 * Inventory batches with live search + summary filter chips
 * (owner 2026-12-20): all / low / out / expired / expiring, each
 * row in the POS shape — icon+form, brand+strength, generic, short
 * batch, strip/piece price, quantity and expiry with a status
 * chip. A row opens the batch page (price + adjust). Batches
 * arrive expiry-first from the server (FEFO), search keeps that
 * order within equal rank.
 */
export function InventoryBatchList({
  batches,
  initialFilter,
}: {
  batches: InventoryBatchListRow[];
  initialFilter: InventoryFilter;
}) {
  const { t, locale } = useLanguage();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InventoryFilter>(initialFilter);

  const counts = useMemo(() => {
    const result = {
      all: batches.length,
      low_stock: 0,
      out_of_stock: 0,
      expired: 0,
      expiring: 0,
    };
    for (const batch of batches) {
      if (batch.status !== "in_stock") result[batch.status] += 1;
      if (batch.expiring) result.expiring += 1;
    }
    return result;
  }, [batches]);

  const filtered = useMemo(() => {
    const byFilter =
      filter === "all"
        ? batches
        : filter === "attention"
          ? batches.filter((batch) => batch.status !== "in_stock")
          : filter === "expiring"
            ? batches.filter((batch) => batch.expiring)
            : batches.filter((batch) => batch.status === filter);
    const q = query.trim();
    if (q === "") return byFilter;
    return byFilter
      .filter((batch) =>
        medicineMatchesQuery(
          [
            batch.brandName,
            batch.genericName,
            batch.strength,
            batch.dosageForm,
            batch.batchNo,
          ],
          q,
        ),
      )
      .sort(
        (a, b) =>
          medicineSearchRank(a.brandName, a.genericName, q) -
          medicineSearchRank(b.brandName, b.genericName, q),
      );
  }, [batches, query, filter]);

  const chips: {
    key: InventoryFilter;
    label: string;
    count: number;
    tone: string;
  }[] = [
    {
      key: "all",
      label: t.inventory.allMedicines,
      count: counts.all,
      tone: "bg-brand-50 text-brand-800 ring-brand-100 dark:bg-brand-950 dark:text-teal-100",
    },
    {
      key: "low_stock",
      label: t.inventory.lowStock,
      count: counts.low_stock,
      tone: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200",
    },
    {
      key: "out_of_stock",
      label: t.inventory.outOfStock,
      count: counts.out_of_stock,
      tone: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-200",
    },
    {
      key: "expired",
      label: t.inventory.expired,
      count: counts.expired,
      tone: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-200",
    },
    {
      key: "expiring",
      label: t.inventory.expiringSoon,
      count: counts.expiring,
      tone: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200",
    },
  ];

  function statusChip(batch: InventoryBatchListRow) {
    const label =
      batch.status === "expired"
        ? t.inventory.expired
        : batch.status === "out_of_stock"
          ? t.inventory.outOfStock
          : batch.status === "low_stock"
            ? t.inventory.lowStock
            : batch.expiring
              ? t.inventory.expiringSoon
              : null;
    if (!label) return null;
    const tone =
      batch.status === "low_stock" ||
      (batch.status === "in_stock" && batch.expiring)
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
          placeholder={t.inventory.searchBatchesPlaceholder}
          aria-label={t.inventory.searchBatchesPlaceholder}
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
              {chip.count}
            </span>
          </button>
        ))}
      </div>

      <p className="mb-2 px-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
        {t.inventory.batchesCount.replace("{n}", String(filtered.length))}
      </p>

      {filtered.length === 0 ? (
        <Card className={PREMIUM_CARD}>
          <CardContent className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <span className={`${PREMIUM_ICON_TILE} size-12 rounded-2xl`}>
              <Package className="size-6" aria-hidden="true" />
            </span>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {batches.length === 0
                ? t.inventory.noBatches
                : t.inventory.noFilteredBatches}
            </p>
            {batches.length > 0 ? (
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
            {filtered.map((batch) => {
              const display = splitMedicineDisplayName(
                batch.brandName,
                batch.strength,
              );
              const FormIcon = dosageFormIcon(batch.dosageForm);
              const formLabel = shortDosageFormLabel(batch.dosageForm);
              const pieces = piecesPerStrip(batch.packSize);
              const chip = statusChip(batch);
              return (
                <li key={batch.id}>
                  <Link
                    href={`/inventory/${batch.id}`}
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
                      </span>
                      {batch.genericName ? (
                        <span className="block truncate text-xs leading-tight text-muted-foreground">
                          {batch.genericName}
                        </span>
                      ) : null}
                      <span className="block truncate text-xs leading-tight text-muted-foreground">
                        {`${t.dashboard.batch} ${shortBatchNo(batch.batchNo) ?? batch.batchNo} · ${t.inventory.minStock} ${batch.minStock}`}
                      </span>
                      {chip ? (
                        <span className="mt-0.5 block">{chip}</span>
                      ) : null}
                    </span>
                    <span className="flex w-[94px] shrink-0 flex-col items-end gap-0.5 text-right">
                      <span className={PREMIUM_PRICE_PILL}>
                        {pieces
                          ? `${formatBDTCompact(stripPrice(batch.sellingPrice, pieces), locale)}/${t.pos.strip}`
                          : formatBDTCompact(batch.sellingPrice, locale)}
                      </span>
                      {pieces ? (
                        <span className="text-[11px] leading-tight text-muted-foreground">
                          {`${formatBDTCompact(batch.sellingPrice, locale)}/${t.pos.piece}`}
                        </span>
                      ) : null}
                      <span className="text-[11px] font-semibold leading-tight tabular-nums text-slate-600 dark:text-slate-300">
                        {t.pos.inStock.replace(
                          "{n}",
                          String(batch.quantity),
                        )}
                      </span>
                      <span
                        className={`text-[11px] leading-tight ${
                          batch.daysLeft <= 30
                            ? "font-semibold text-red-700 dark:text-red-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {t.pos.expLine.replace(
                          "{date}",
                          formatMonthYearBD(batch.expiryDate, locale),
                        )}
                      </span>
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
    </div>
  );
}
