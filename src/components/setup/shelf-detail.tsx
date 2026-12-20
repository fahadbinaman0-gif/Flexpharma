"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExpiryDateField } from "@/components/medicines/expiry-date-field";
import { todayDhakaISO } from "@/lib/dates";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { shortCompanyName } from "@/lib/medicine-labels";
import {
  planShelfSelections,
  type ShelfItemReason,
} from "@/lib/shelf-setup";
import type { ShelfRowView, ShelfSetupResult } from "@/lib/server/shelf-setup";
import { submitShelfAction } from "@/lib/server/shelf-setup-actions";
import { formatBDT } from "@/lib/money";
import {
  defaultPackSize,
  entryPriceToPiece,
  piecePriceToEntry,
  piecesPerStrip,
} from "@/lib/strip-pricing";

interface RowFields {
  ticked: boolean;
  quantity: string;
  sellingPrice: string;
  purchasePrice: string;
  expiryDate: string;
}

/**
 * One shelf: tick what you stock, enter quantity + selling price
 * (purchase price only for roles with cost.view — the server drops
 * it for everyone else) + expiry per ticked row. Already-stocked
 * rows are shown ticked-off and skipped; a ticked new medicine
 * without complete stock details is added as a medicine only
 * (the note at the top says so — stock is never guessed). The
 * same pure validation runs here for instant feedback and again
 * on the server, which re-derives state from fresh reads.
 */
export function ShelfDetail({
  shelfId,
  rows,
  branchName,
  canViewCost,
}: {
  shelfId: string;
  rows: ShelfRowView[];
  branchName: string;
  canViewCost: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const s = t.welcomeSetup;
  const inv = t.inventory;
  const [isPending, startTransition] = useTransition();
  const [fields, setFields] = useState<Record<string, RowFields>>(() =>
    Object.fromEntries(
      rows.map((row) => [
        row.itemId,
        {
          ticked: false,
          quantity: "",
          // Strip entry: catalog retail is per piece, field shows strip.
          sellingPrice:
            row.retailPrice === null
              ? ""
              : String(
                  piecePriceToEntry(
                    row.retailPrice,
                    piecesPerStrip(defaultPackSize(row.dosageForm)),
                  ),
                ),
          purchasePrice: "",
          expiryDate: "",
        },
      ]),
    ),
  );
  const [rowReasons, setRowReasons] = useState<
    Record<string, ShelfItemReason>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ShelfSetupResult | null>(null);

  const update = (itemId: string, patch: Partial<RowFields>) =>
    setFields((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], ...patch },
    }));

  const piecesForRow = (row: ShelfRowView) =>
    piecesPerStrip(defaultPackSize(row.dosageForm));
  // Entered strip prices converted to per-piece before planning
  // and submitting — server/storage stay per piece.
  const selections = rows.map((row) => {
    const entered = fields[row.itemId];
    const pieces = piecesForRow(row);
    const convert = (value: string) =>
      value.trim() === "" || !pieces
        ? value
        : String(entryPriceToPiece(Number(value) || 0, pieces));
    return {
      itemId: row.itemId,
      state: row.state,
      ...entered,
      sellingPrice: convert(entered.sellingPrice),
      purchasePrice: convert(entered.purchasePrice),
    };
  });

  const onSave = () => {
    setError(null);
    setResult(null);
    if (!selections.some((selection) => selection.ticked)) {
      setError(s.tickSomething);
      return;
    }
    const plans = planShelfSelections(selections, todayDhakaISO());
    const invalid = plans.filter((plan) => plan.action === "invalid");
    if (invalid.length > 0) {
      setRowReasons(
        Object.fromEntries(
          invalid.map((plan) => [plan.itemId, plan.reason ?? "incompleteStock"]),
        ),
      );
      setError(s.errors.invalidRows);
      return;
    }
    setRowReasons({});
    startTransition(async () => {
      const response = await submitShelfAction(
        shelfId,
        selections.map((selection) => ({
          itemId: selection.itemId,
          ticked: selection.ticked,
          quantity: selection.quantity,
          sellingPrice: selection.sellingPrice,
          purchasePrice: selection.purchasePrice,
          expiryDate: selection.expiryDate,
        })),
      );
      if (!response.ok) {
        if (response.errorCode === "planLimit" && response.plan) {
          setError(
            s.planLimit
              .replace("{current}", String(response.plan.current))
              .replace("{new}", String(response.plan.added))
              .replace("{max}", String(response.plan.max)),
          );
        } else if (response.errorCode === "invalidRows" && response.invalid) {
          setRowReasons(
            Object.fromEntries(
              response.invalid.map((row) => [
                row.itemId,
                row.reason as ShelfItemReason,
              ]),
            ),
          );
          setError(s.errors.invalidRows);
        } else {
          setError(s.errors[response.errorCode]);
        }
        return;
      }
      setResult(response.result);
      toast.success(t.common.saved);
      router.refresh();
    });
  };

  const selectedCount = selections.filter(
    (selection) => selection.ticked,
  ).length;

  const reasonText = (reason: ShelfItemReason): string | null => {
    if (reason === "notTicked" || reason === "alreadyStocked") return null;
    return s.reasons[reason];
  };

  return (
    <div className="min-w-0 space-y-4">
      <Card>
        <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
          {s.shelfNote.replace("{branch}", branchName)}
        </CardContent>
      </Card>

      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      {result ? (
        <Card>
          <CardContent className="space-y-2 pt-6 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2
                className="size-5 text-green-600 dark:text-green-400"
                aria-hidden="true"
              />
              {s.resultTitle}
            </p>
            <ul className="list-inside list-disc text-muted-foreground">
              {result.createdMedicines > 0 ? (
                <li>
                  {s.resultCreated.replace(
                    "{n}",
                    String(result.createdMedicines),
                  )}
                </li>
              ) : null}
              {result.addedBatches > 0 ? (
                <li>
                  {s.resultBatches.replace("{n}", String(result.addedBatches))}
                </li>
              ) : null}
              {result.medicineOnly > 0 ? (
                <li>
                  {s.resultMedicineOnly.replace(
                    "{n}",
                    String(result.medicineOnly),
                  )}
                </li>
              ) : null}
              {result.skippedStocked > 0 ? (
                <li>
                  {s.resultSkipped.replace(
                    "{n}",
                    String(result.skippedStocked),
                  )}
                </li>
              ) : null}
              {result.failed > 0 ? (
                <li>
                  {s.resultFailed.replace("{n}", String(result.failed))}
                </li>
              ) : null}
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button asChild variant="secondary">
                <Link href="/setup">{s.anotherShelf}</Link>
              </Button>
              <Button asChild>
                <Link href="/medicines">{s.viewMedicines}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <ul className="space-y-3">
        {rows.map((row) => {
          const rowFields = fields[row.itemId];
          const stripPieces = piecesForRow(row);
          const disabled =
            row.state === "stocked" || row.state === "unresolved";
          const name = medicineDisplayName(row.brandName, row.strength);
          const reason = rowReasons[row.itemId]
            ? reasonText(rowReasons[row.itemId])
            : null;
          return (
            <li key={row.itemId}>
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-start gap-3">
                    <Input
                      type="checkbox"
                      id={`shelf-${row.itemId}`}
                      aria-label={s.tickLabel.replace("{name}", name)}
                      checked={rowFields.ticked}
                      disabled={disabled}
                      onChange={(event) =>
                        update(row.itemId, { ticked: event.target.checked })
                      }
                      className="mt-0.5 size-5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <Label
                        htmlFor={`shelf-${row.itemId}`}
                        className="text-sm font-semibold"
                      >
                        {name}
                      </Label>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {[
                          row.genericName,
                          row.dosageForm,
                          shortCompanyName(row.manufacturer),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {row.state === "stocked" ? (
                        <span className="mt-1.5 inline-block rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950/60 dark:text-green-400">
                          {s.alreadyStocked}
                        </span>
                      ) : row.state === "exists" ? (
                        <span className="mt-1.5 inline-block rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                          {s.existsNoStock}
                        </span>
                      ) : row.state === "unresolved" ? (
                        <span className="mt-1.5 inline-block rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          {s.notInCatalogue}
                        </span>
                      ) : null}

                      {rowFields.ticked && !disabled ? (
                        <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label htmlFor={`qty-${row.itemId}`}>
                              {inv.quantity}
                            </Label>
                            <Input
                              id={`qty-${row.itemId}`}
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              className="min-w-0"
                              value={rowFields.quantity}
                              onChange={(event) =>
                                update(row.itemId, {
                                  quantity: event.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label htmlFor={`selling-${row.itemId}`}>
                              {stripPieces ? inv.sellingPriceStrip : inv.sellingPrice}
                            </Label>
                            <Input
                              id={`selling-${row.itemId}`}
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              className="min-w-0"
                              value={rowFields.sellingPrice}
                              onChange={(event) =>
                                update(row.itemId, {
                                  sellingPrice: event.target.value,
                                })
                              }
                            />
                            {stripPieces ? (
                              <p className="text-xs text-muted-foreground">
                                = {formatBDT(entryPriceToPiece(Number(rowFields.sellingPrice) || 0, stripPieces))} / {t.pos.piece}
                              </p>
                            ) : null}
                          </div>
                          {canViewCost ? (
                            <div className="flex min-w-0 flex-col gap-1.5">
                              <Label htmlFor={`purchase-${row.itemId}`}>
                                {stripPieces ? inv.purchasePriceStrip : inv.purchasePrice}
                              </Label>
                              <Input
                                id={`purchase-${row.itemId}`}
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                className="min-w-0"
                                value={rowFields.purchasePrice}
                                onChange={(event) =>
                                  update(row.itemId, {
                                    purchasePrice: event.target.value,
                                  })
                                }
                              />
                              {stripPieces ? (
                                <p className="text-xs text-muted-foreground">
                                  = {formatBDT(entryPriceToPiece(Number(rowFields.purchasePrice) || 0, stripPieces))} / {t.pos.piece}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <Label htmlFor={`expiry-${row.itemId}`}>
                              {inv.expiryDate}
                            </Label>
                            <ExpiryDateField
                              id={`expiry-${row.itemId}`}
                              value={rowFields.expiryDate}
                              onChange={(value) =>
                                update(row.itemId, { expiryDate: value })
                              }
                            />
                          </div>
                        </div>
                      ) : null}
                      {reason ? (
                        <p role="alert" className="mt-2 text-xs text-destructive">
                          {reason}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      {/* Sticky save bar: save after ticking even one medicine,
          without scrolling to the very bottom (owner 2026-12-18). */}
      <div className="sticky bottom-3 z-20 flex items-center justify-between gap-3 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85 [margin-bottom:env(safe-area-inset-bottom)]">
        <p className="min-w-0 text-sm font-medium" aria-live="polite">
          {s.selectedCount.replace("{n}", String(selectedCount))}
        </p>
        <Button
          type="button"
          onClick={onSave}
          disabled={isPending || selectedCount === 0}
          className="shrink-0"
        >
          {isPending ? s.saving : s.saveShelf}
        </Button>
      </div>
    </div>
  );
}
