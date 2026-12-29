"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { CircleAlert, Clock3 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { formatDateTimeBD } from "@/lib/dates";
import { computeVariance } from "@/lib/shifts";
import {
  closeShiftAction,
  getShiftStateAction,
  openShiftAction,
} from "@/lib/server/shift-actions";
import type { BranchShiftState } from "@/lib/server/shifts";

/**
 * Shift float + cash variance card (migration 0042), on the Shift
 * page (/pos/shifts, sidebar "Shift") since 2026-12-12 — the owner
 * moved it off the POS counter so search is first there.
 *
 * One open shift per user per branch. While a shift is open the card
 * shows the float, the cash in/out and cash expenses so far (the
 * payments ledger, migration 0055) and the expected drawer
 * cash; closing asks for the counted cash and shows the expected
 * figure and the over/short variance BEFORE confirming — the
 * variance is computed live from the server-loaded figures with the
 * same formula the close_shift() RPC applies in SQL, and the RPC's
 * stored figures are the authority afterwards.
 *
 * applied yet the state action returns available: false and the card
 * says so plainly instead of faking data.
 * Expected cash is float + cash in − cash out − cash expenses for
 * the opener in the window — the close form says so.
 */
export function ShiftPanel({
  branchId,
  showHistoryLink = true,
}: {
  branchId: string;
  /** Off on the Shift page itself, where history is already below. */
  showHistoryLink?: boolean;
}) {
  const { t, locale } = useLanguage();
  const [state, setState] = useState<BranchShiftState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [floatStr, setFloatStr] = useState("");
  const [closeOpen, setCloseOpen] = useState(false);
  const [countedStr, setCountedStr] = useState("");

  const load = (id: string) => {
    getShiftStateAction(id).then((next) => {
      setState(next);
      if (!next.available) setError(null);
    });
  };

  useEffect(() => {
    let cancelled = false;
    getShiftStateAction(branchId).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  const s = t.shifts;
  const openShift = state?.openShift ?? null;

  // Live close preview: expected and variance as the counted cash
  // is typed, before anything is confirmed.
  const counted = countedStr.trim() === "" ? null : Number(countedStr);
  const countedValid =
    counted !== null && Number.isFinite(counted) && counted >= 0;
  const previewVariance =
    openShift && countedValid
      ? computeVariance(counted, openShift.expectedCashNow)
      : null;

  const varianceLabel = (variance: number): string => {
    if (variance > 0) return s.over.replace("{amount}", formatBDT(variance, locale));
    if (variance < 0) return s.short.replace("{amount}", formatBDT(-variance, locale));
    return s.exact;
  };

  const onOpen = () => {
    setError(null);
    startTransition(async () => {
      const result = await openShiftAction({
        branchId,
        openingFloat: floatStr.trim() === "" ? 0 : Number(floatStr),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFloatStr("");
      toast.success(s.shiftOpened);
      load(branchId);
    });
  };

  const onClose = () => {
    if (!openShift || !countedValid) return;
    setError(null);
    startTransition(async () => {
      const result = await closeShiftAction({
        shiftId: openShift.id,
        countedCash: counted,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCloseOpen(false);
      setCountedStr("");
      toast.success(
        result.close
          ? `${s.shiftClosed} ${varianceLabel(result.close.variance)}`
          : s.shiftClosed,
      );
      load(branchId);
    });
  };

  return (
    <Card className="mb-4">
      <CardContent className="space-y-3 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Clock3 className="size-4" aria-hidden="true" />
            {s.title}
          </h2>
          {showHistoryLink ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/pos/shifts">{s.viewHistory}</Link>
            </Button>
          ) : null}
        </div>

        {error ? (
          <div
            role="alert"
            className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        {state === null ? (
          <p className="text-sm text-muted-foreground">…</p>
        ) : !state.available ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {s.notSetup}
          </p>
        ) : openShift ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {s.openedAt.replace(
                "{time}",
                formatDateTimeBD(openShift.opened_at, locale),
              )}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                <dt className="text-xs text-muted-foreground">{s.openingFloat}</dt>
                <dd className="break-words font-semibold tabular-nums">
                  {formatBDT(openShift.opening_float, locale)}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                <dt className="text-xs text-muted-foreground">
                  {s.cashInSoFar}
                </dt>
                <dd className="break-words font-semibold tabular-nums">
                  {formatBDT(openShift.cashIn, locale)}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                <dt className="text-xs text-muted-foreground">
                  {s.cashOutSoFar}
                </dt>
                <dd className="break-words font-semibold tabular-nums">
                  {formatBDT(openShift.cashOut, locale)}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                <dt className="text-xs text-muted-foreground">
                  {s.cashExpensesSoFar}
                </dt>
                <dd className="break-words font-semibold tabular-nums">
                  {formatBDT(openShift.cashExpenses, locale)}
                </dd>
              </div>
              <div className="col-span-2 min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60 sm:col-span-1">
                <dt className="text-xs text-muted-foreground">{s.expectedCash}</dt>
                <dd className="break-words font-semibold tabular-nums">
                  {formatBDT(openShift.expectedCashNow, locale)}
                </dd>
              </div>
            </dl>
            {closeOpen ? (
              <div className="space-y-3 rounded-xl border p-3">
                <div>
                  <Label htmlFor="shift-counted-cash">{s.countedCash}</Label>
                  <Input
                    id="shift-counted-cash"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={countedStr}
                    onChange={(e) => setCountedStr(e.target.value)}
                    className="mt-1"
                    autoComplete="off"
                  />
                </div>
                {previewVariance !== null ? (
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                      <dt className="text-xs text-muted-foreground">
                        {s.expectedCash}
                      </dt>
                      <dd className="break-words font-semibold tabular-nums">
                        {formatBDT(openShift.expectedCashNow, locale)}
                      </dd>
                    </div>
                    <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                      <dt className="text-xs text-muted-foreground">{s.variance}</dt>
                      <dd
                        className={
                          previewVariance > 0
                            ? "font-semibold text-emerald-700 dark:text-emerald-400"
                            : previewVariance < 0
                              ? "font-semibold text-destructive"
                              : "font-semibold"
                        }
                      >
                        {varianceLabel(previewVariance)}
                      </dd>
                    </div>
                  </dl>
                ) : null}
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {s.closeNote}
                </p>
                <div className="flex gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
                  <Button
                    type="button"
                    onClick={onClose}
                    disabled={!countedValid || isPending}
                  >
                    {isPending ? s.closingShift : s.confirmClose}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setCloseOpen(false);
                      setCountedStr("");
                    }}
                  >
                    {t.common.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" className="w-full sm:w-auto" onClick={() => setCloseOpen(true)}>
                {s.closeShift}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {s.noOpenShift}
            </p>
            <div className="flex flex-wrap items-end gap-2 [&>button]:w-full sm:[&>button]:w-auto">
              <div className="min-w-0 flex-1 sm:flex-none">
                <Label htmlFor="shift-opening-float">{s.openingFloat}</Label>
                <Input
                  id="shift-opening-float"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={floatStr}
                  onChange={(e) => setFloatStr(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 w-full min-w-40 sm:w-40"
                  autoComplete="off"
                />
              </div>
              <Button type="button" onClick={onOpen} disabled={isPending}>
                {isPending ? s.openingShift : s.openShift}
              </Button>
            </div>
          </div>
        )}

        {state !== null && state.available && state.recent.length > 0 ? (
          <div className="border-t pt-3">
            <h3 className="mb-2 text-sm font-medium">{s.recentShifts}</h3>
            <ul className="divide-y">
              {state.recent.map((shift) => {
                const variance = Number(shift.variance ?? 0);
                return (
                  <li
                    key={shift.id}
                    className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-2 text-sm first:pt-0 last:pb-0"
                  >
                    <span className="text-muted-foreground">
                      {formatDateTimeBD(shift.closed_at ?? shift.opened_at, locale)}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">
                        {formatBDT(shift.counted_cash ?? 0, locale)} /{" "}
                        {formatBDT(shift.expected_cash ?? 0, locale)}
                      </span>
                      <Badge
                        variant={variance === 0 ? "secondary" : "outline"}
                        className={
                          variance > 0
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
                            : variance < 0
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : ""
                        }
                      >
                        {varianceLabel(variance)}
                      </Badge>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : state !== null && state.available ? (
          <p className="border-t pt-3 text-sm text-muted-foreground">
            {s.noClosedShifts}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
