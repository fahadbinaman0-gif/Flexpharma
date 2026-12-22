"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CircleAlert,
  ClipboardCheck,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatDateBD } from "@/lib/dates";
import { formatBDT } from "@/lib/money";
import {
  lineVariance,
  summarizeStockTake,
  type StockTakeLine,
  type StockTakeSearchMedicine,
} from "@/lib/stock-take";
import {
  addMedicineToStockTakeAction,
  applyStockTakeAction,
  discardStockTakeAction,
  removeStockTakeItemAction,
  searchStockTakeMedicinesAction,
  setCountedQtyAction,
} from "@/lib/server/stock-take-actions";
import type {
  StockTakeItemRow,
  StockTakeRow,
} from "@/lib/supabase/database.types";

export type CountingItem = StockTakeItemRow & {
  purchasePrice: number | null;
};

/**
 * The counting screen: search a medicine, its batches join the
 * count, enter the counted quantity per batch standing at the
 * shelf. Counts save as you go (blur / stepper), the summary and
 * variance badges update live, and applying is one confirmed
 * action at the bottom. A completed stock take renders read-only
 * with what was adjusted.
 */
export function StockTakeCounting({
  take,
  items,
  canApply,
}: {
  take: StockTakeRow;
  items: CountingItem[];
  canApply: boolean;
}) {
  const { t, locale } = useLanguage();
  const s = t.stockTake;
  const router = useRouter();
  const isDraft = take.status === "draft";

  const [counted, setCounted] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      items.map((item) => [
        item.id,
        item.counted_qty === null ? "" : String(item.counted_qty),
      ]),
    ),
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"apply" | "discard" | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const [term, setTerm] = useState("");
  const [results, setResults] = useState<StockTakeSearchMedicine[]>([]);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    const clean = term.trim();
    if (!isDraft || clean.length < 2) return;
    const seq = ++searchSeq.current;
    const timer = setTimeout(() => {
      searchStockTakeMedicinesAction(take.id, clean)
        .then((found) => {
          if (searchSeq.current === seq) setResults(found);
        })
        .catch(() => {
          if (searchSeq.current === seq) setResults([]);
        })
        .finally(() => {
          if (searchSeq.current === seq) setSearching(false);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [term, take.id, isDraft]);

  const lines: StockTakeLine[] = useMemo(
    () =>
      items.map((item) => {
        const raw = counted[item.id] ?? "";
        const parsed = raw.trim() === "" ? null : Number(raw);
        return {
          itemId: item.id,
          batchId: item.batch_id,
          medicineId: item.medicine_id,
          systemQty: item.system_qty,
          countedQty:
            parsed !== null && Number.isInteger(parsed) && parsed >= 0
              ? parsed
              : null,
          purchasePrice: item.purchasePrice,
        };
      }),
    [items, counted],
  );
  const summary = useMemo(() => summarizeStockTake(lines), [lines]);
  const lineByItem = useMemo(
    () => new Map(lines.map((line) => [line.itemId, line])),
    [lines],
  );

  const groups = useMemo(() => {
    const byMedicine = new Map<string, CountingItem[]>();
    for (const item of items) {
      const key = item.medicine_id ?? item.medicine_label;
      const group = byMedicine.get(key) ?? [];
      group.push(item);
      byMedicine.set(key, group);
    }
    return [...byMedicine.values()];
  }, [items]);

  function saveCount(itemId: string, raw: string) {
    const value = raw.trim() === "" ? null : Number(raw);
    if (value !== null && (!Number.isInteger(value) || value < 0)) {
      setError(s.countedQty + ": 0+");
      return;
    }
    setSavingId(itemId);
    setSavedId(null);
    startTransition(async () => {
      const result = await setCountedQtyAction(take.id, itemId, value);
      setSavingId(null);
      if (!result.ok) {
        setError(result.error);
      } else {
        setError(null);
        setSavedId(itemId);
      }
    });
  }

  function step(item: CountingItem, delta: number) {
    const current = Number(counted[item.id] ?? "") || 0;
    const next = Math.max(0, current + delta);
    setCounted((prev) => ({ ...prev, [item.id]: String(next) }));
    saveCount(item.id, String(next));
  }

  function addMedicine(medicine: StockTakeSearchMedicine) {
    setAddingId(medicine.medicineId);
    startTransition(async () => {
      const result = await addMedicineToStockTakeAction(
        take.id,
        medicine.medicineId,
      );
      setAddingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setTerm("");
      setResults([]);
      router.refresh();
    });
  }

  function varianceBadge(item: CountingItem) {
    const line = lineByItem.get(item.id);
    const variance = line ? lineVariance(line) : null;
    if (variance === null) {
      return (
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {s.notCountedYet}
        </span>
      );
    }
    if (variance === 0) {
      return (
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {s.matches}
        </span>
      );
    }
    if (variance < 0) {
      return (
        <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-800 dark:bg-red-950 dark:text-red-300">
          {s.short.replace("{n}", String(-variance))}
        </span>
      );
    }
    return (
      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
        {s.over.replace("{n}", String(variance))}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p
          role="alert"
          className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="flex gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          <ClipboardCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {message}
        </p>
      ) : null}
      {take.apply_note ? (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardContent className="p-4">
            <p className="text-sm font-semibold">{s.applyNoteTitle}</p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {take.apply_note}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {isDraft ? (
        <Card>
          <CardContent className="p-4">
            <label
              htmlFor="stock-take-search"
              className="text-sm font-medium"
            >
              {s.searchPlaceholder}
            </label>
            <div className="relative mt-2">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="stock-take-search"
                value={term}
                onChange={(event) => {
                  setTerm(event.target.value);
                  setSearching(event.target.value.trim().length >= 2);
                }}
                placeholder={s.searchPlaceholder}
                className="h-12 min-w-0 pl-9 text-base"
                autoComplete="off"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{s.searchHint}</p>
            {term.trim().length >= 2 ? (
              <div className="mt-3 flex flex-col divide-y rounded-xl border">
                {searching ? (
                  <p className="p-3 text-sm text-muted-foreground">…</p>
                ) : results.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">
                    {s.noSearchResults}
                  </p>
                ) : (
                  results.map((medicine) => {
                    const allAdded =
                      medicine.batches.length > 0 &&
                      medicine.batches.every((batch) => batch.alreadyAdded);
                    return (
                      <div
                        key={medicine.medicineId}
                        className="flex min-w-0 items-center gap-3 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {medicine.label}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {medicine.genericName ? `${medicine.genericName} · ` : ""}
                            {medicine.batches.length === 0
                              ? s.noBatches
                              : `${medicine.batches.length} ${medicine.batches.length === 1 ? t.inventory.batchOne : t.inventory.batchesMany} · ${medicine.batches.reduce((sum, batch) => sum + batch.quantityOnHand, 0)} ${t.inventory.unitsOnHand}`}
                          </p>
                        </div>
                        <Button
                          type="button"
                          className="h-11 shrink-0"
                          disabled={
                            allAdded ||
                            medicine.batches.length === 0 ||
                            addingId === medicine.medicineId
                          }
                          onClick={() => addMedicine(medicine)}
                        >
                          {allAdded ? (
                            <>
                              <Check className="size-4" aria-hidden="true" />
                              {s.added}
                            </>
                          ) : (
                            <>
                              <Plus className="size-4" aria-hidden="true" />
                              {s.addToCount}
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {s.emptyCount}
          </CardContent>
        </Card>
      ) : (
        groups.map((group) => (
          <Card key={group[0].medicine_id ?? group[0].medicine_label}>
            <CardContent className="p-4">
              <h2 className="text-base font-semibold">
                {group[0].medicine_label}
              </h2>
              <div className="mt-3 flex flex-col divide-y">
                {group.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {item.batch_no
                          ? s.batch.replace("{batch}", item.batch_no)
                          : s.batch.replace("{batch}", "—")}
                        {item.expiry_date
                          ? ` · ${s.expires.replace("{date}", formatDateBD(item.expiry_date, locale))}`
                          : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {s.systemQty}: {item.system_qty}
                        {!isDraft
                          ? ` · ${s.countedQty}: ${item.counted_qty ?? "—"} · ${
                              item.applied_delta !== null
                                ? s.appliedDelta.replace(
                                    "{delta}",
                                    item.applied_delta > 0
                                      ? `+${item.applied_delta}`
                                      : String(item.applied_delta),
                                  )
                                : s.notApplied
                            }`
                          : ""}
                      </p>
                      <div className="mt-2">{varianceBadge(item)}</div>
                    </div>
                    {isDraft ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-12 w-11 shrink-0 px-0"
                          aria-label="-1"
                          onClick={() => step(item, -1)}
                        >
                          <Minus className="size-5" aria-hidden="true" />
                        </Button>
                        <div className="min-w-0">
                          <label
                            htmlFor={`count-${item.id}`}
                            className="sr-only"
                          >
                            {s.countedQty}
                          </label>
                          <Input
                            id={`count-${item.id}`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={counted[item.id] ?? ""}
                            placeholder={String(item.system_qty)}
                            onChange={(event) =>
                              setCounted((prev) => ({
                                ...prev,
                                [item.id]: event.target.value,
                              }))
                            }
                            onBlur={(event) =>
                              saveCount(item.id, event.target.value)
                            }
                            className="h-12 w-24 min-w-0 text-center text-lg font-semibold"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-12 w-11 shrink-0 px-0"
                          aria-label="+1"
                          onClick={() => step(item, 1)}
                        >
                          <Plus className="size-5" aria-hidden="true" />
                        </Button>
                        <span className="w-14 shrink-0 text-xs text-muted-foreground">
                          {savingId === item.id
                            ? s.saving
                            : savedId === item.id
                              ? s.saved
                              : ""}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-12 w-11 shrink-0 px-0 text-destructive"
                          aria-label={s.removeBatch}
                          onClick={() =>
                            startTransition(async () => {
                              const result = await removeStockTakeItemAction(
                                take.id,
                                item.id,
                              );
                              if (!result.ok) setError(result.error);
                              else router.refresh();
                            })
                          }
                        >
                          <X className="size-5" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))
      )}

      <Card>
        <CardContent className="p-4">
          <h2 className="text-base font-semibold">{s.summaryTitle}</h2>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 [&>div]:rounded-xl [&>div]:bg-muted/50 [&>div]:p-3">
            <div>
              <dt className="text-xs text-muted-foreground">{s.medicinesCounted}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                {summary.medicinesCounted}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{s.batchesCounted}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                {summary.batchesCounted} / {summary.batchesTotal}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {s.batchesWithVariance}
              </dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">
                {summary.batchesWithVariance}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{s.unitsShort}</dt>
              <dd className="text-lg font-semibold text-red-700 dark:text-red-300">
                {summary.unitsShort}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{s.unitsOver}</dt>
              <dd className="text-lg font-semibold text-amber-700 dark:text-amber-300">
                {summary.unitsOver}
              </dd>
            </div>
            {summary.varianceValue !== null ? (
              <div>
                <dt className="text-xs text-muted-foreground">{s.varianceValue}</dt>
                <dd
                  className={`text-lg font-semibold ${
                    summary.varianceValue < 0
                      ? "text-red-700 dark:text-red-300"
                      : summary.varianceValue > 0
                        ? "text-amber-700 dark:text-amber-300"
                        : ""
                  }`}
                >
                  {formatBDT(summary.varianceValue, locale)}
                </dd>
              </div>
            ) : null}
          </dl>

          {isDraft ? (
            <div className="mt-5 flex flex-col gap-3">
              {!canApply ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {s.ownerManagerApplies}
                </p>
              ) : null}
              {confirming === "discard" ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3">
                  <p className="text-sm leading-relaxed text-destructive">
                    {s.discardConfirm}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      className="h-11"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await discardStockTakeAction(take.id);
                          if (!result.ok) setError(result.error);
                          // On success the action redirects to the list.
                        })
                      }
                    >
                      {isPending ? "…" : s.discardConfirmButton}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-11"
                      disabled={isPending}
                      onClick={() => setConfirming(null)}
                    >
                      {t.common.cancel}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-12 text-destructive"
                    onClick={() => setConfirming("discard")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    {s.discardButton}
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Sticky action bar: counted progress + Apply from anywhere in
          the long counting list, no scroll to the bottom
          (owner 2026-12-18). The apply confirmation lives in the bar
          itself so it is visible wherever Apply was tapped. */}
      {isDraft ? (
        <div className="sticky bottom-3 z-20 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85 [margin-bottom:env(safe-area-inset-bottom)]">
          {confirming === "apply" ? (
            <div>
              <p className="text-sm font-semibold">{s.applyTitle}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {s.applyBody}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="h-11"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await applyStockTakeAction(take.id);
                      setConfirming(null);
                      if (!result.ok) {
                        setError(result.error);
                      } else {
                        setError(null);
                        setMessage(result.message ?? null);
                        router.refresh();
                      }
                    })
                  }
                >
                  {isPending ? s.applying : s.applyConfirmButton}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11"
                  disabled={isPending}
                  onClick={() => setConfirming(null)}
                >
                  {t.common.cancel}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-sm font-medium" aria-live="polite">
                {s.countedProgress
                  .replace("{counted}", String(summary.batchesCounted))
                  .replace("{total}", String(summary.batchesTotal))}
              </p>
              {canApply ? (
                <Button
                  type="button"
                  className="h-11 shrink-0"
                  disabled={summary.batchesCounted === 0}
                  onClick={() => setConfirming("apply")}
                >
                  <ClipboardCheck className="size-4" aria-hidden="true" />
                  {s.applyButton}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
