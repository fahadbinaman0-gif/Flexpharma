"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Trash2 } from "lucide-react";
import { BarcodeScanIcon as ScanBarcode } from "@/components/sales/scan-icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarcodeScannerDialog } from "@/components/barcode/barcode-scanner-dialog";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import {
  posMedicineEditSchema,
  type PosMedicineEditValues,
} from "@/lib/validation/inventory";
import {
  listBatchesForMedicineAction,
  removeBatchAction,
  updatePosMedicineAction,
  type PosBatchRow,
} from "@/lib/server/inventory-actions";
import { formatBDT } from "@/lib/money";
import {
  entryPriceToPiece,
  piecePriceToEntry,
  piecesPerStrip,
} from "@/lib/strip-pricing";
import type { MedicineRow } from "@/lib/supabase/database.types";

/**
 * Edit a medicine from the POS counter — the small pencil button
 * beside a search result. The medicine's own details plus every
 * batch's purchase and selling prices, in one place, without leaving
 * the counter. The selling price is what POS charges, so a batch
 * saved with a 0 price is fixed here in one tap. Only the sections
 * the role may change are shown (Medicines switch / Inventory
 * switch); the server action enforces the same permissions.
 * Past sales are never touched: prices are read at sale time.
 */
export function PosMedicineEditDialog({
  medicine,
  canEditMedicine,
  canEditPrices,
  canViewCost,
  onClose,
  onSaved,
  onChanged,
}: {
  medicine: MedicineRow;
  canEditMedicine?: boolean;
  canEditPrices?: boolean;
  /** Cost visibility (Feature 8, owner only): without it the batch
  purchase prices are hidden — the dialog edits selling prices
  only, and the server keeps the recorded purchase price. */
  canViewCost?: boolean;
  onClose: () => void;
  onSaved: (medicine: MedicineRow, batches: PosBatchRow[]) => void;
  /** Refresh behind the dialog (batch removed) without closing it. */
  onChanged?: () => void;
}) {
  const { t } = useLanguage();
  const [batches, setBatches] = useState<PosBatchRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    reset,
    formState: { errors },
  } = useForm<PosMedicineEditValues>({
    resolver: zodResolver(posMedicineEditSchema),
    defaultValues: {
      medicineId: medicine.id,
      brandName: medicine.brand_name,
      genericName: medicine.generic_name ?? "",
      strength: medicine.strength ?? "",
      dosageForm: medicine.dosage_form ?? "",
      manufacturer: medicine.manufacturer ?? "",
      barcode: medicine.barcode ?? "",
      packSize: medicine.pack_size ?? "",
      unit: medicine.unit ?? "",
      minStock: medicine.min_stock ?? 10,
      batches: {},
    },
  });

  // Strip entry follows the pieces-per-strip field live, so
  // correcting 10 → 7 re-reads the batch prices as 7-piece strips.
  const watchedPackSize = useWatch({ control, name: "packSize" });
  const watchedBatches = useWatch({ control, name: "batches" });
  const stripPieces = piecesPerStrip(watchedPackSize);
  useEffect(() => {
    if (!canEditPrices) return;
    let cancelled = false;
    listBatchesForMedicineAction(medicine.id).then((rows) => {
      if (cancelled) return;
      setBatches(rows);
      reset({
        ...getValues(),
        batches: Object.fromEntries(
          rows.map((row) => [
            row.id,
            {
              // Strip entry (owner 2026-12-20): field shows the
              // strip price when pieces-per-strip is known.
              sellingPrice: piecePriceToEntry(
                row.sellingPrice,
                piecesPerStrip(medicine.pack_size),
              ),
              // Hidden cost arrives as null: seed 0 so the form
              // still validates, and never send it back — the
              // server keeps the recorded price (see the action).
              purchasePrice: piecePriceToEntry(
                row.purchasePrice ?? 0,
                piecesPerStrip(medicine.pack_size),
              ),
              quantity: row.quantityOnHand,
              expiryDate: row.expiryDate,
            },
          ]),
        ),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [medicine.id, medicine.pack_size, canEditPrices, getValues, reset]);

  const onSubmit = (values: PosMedicineEditValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("medicineId", medicine.id);
      if (canEditMedicine) {
        for (const key of [
          "brandName",
          "genericName",
          "strength",
          "dosageForm",
          "manufacturer",
          "barcode",
          "packSize",
          "unit",
          "minStock",
        ] as const) {
          formData.set(key, String(values[key] ?? ""));
        }
      }
      if (canEditPrices) {
        for (const [batchId, prices] of Object.entries(values.batches ?? {})) {
          formData.set(`batch-${batchId}-sellingPrice`, String(entryPriceToPiece(Number(prices.sellingPrice), stripPieces)));
          formData.set(`batch-${batchId}-quantity`, String(prices.quantity));
          formData.set(`batch-${batchId}-expiryDate`, String(prices.expiryDate));
          // Cost is sent only when this role may see it: without
          // cost.view the server keeps the recorded purchase price
          // and ignores any submitted value.
          if (canViewCost) {
            formData.set(`batch-${batchId}-purchasePrice`, String(entryPriceToPiece(Number(prices.purchasePrice), stripPieces)));
          }
        }
      }
      const result = await updatePosMedicineAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t.common.saved);
      onSaved(result.medicine, result.batches);
    });
  };

  const onRemoveBatch = (batch: PosBatchRow) => {
    setError(null);
    startTransition(async () => {
      const result = await removeBatchAction(batch.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBatches((rows) => rows?.filter((row) => row.id !== batch.id) ?? rows);
      setConfirmRemoveId(null);
      toast.success(t.inventory.batchRemoved);
      onChanged?.();
    });
  };

  const inv = t.inventory;
  const medicineField = (
    id:
      | "brandName"
      | "genericName"
      | "strength"
      | "dosageForm"
      | "manufacturer"
      | "barcode"
      | "packSize"
      | "unit"
      | "minStock",
    label: string,
    inputProps?: { type?: string; min?: string; step?: string; inputMode?: "decimal" | "numeric" | "text" },
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`pos-edit-${id}`}>{label}</Label>
      <Input
        id={`pos-edit-${id}`}
        aria-invalid={Boolean(errors[id])}
        {...register(id)}
        {...inputProps}
      />
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  return (
    <>
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={inv.editMedicine}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[85vh] max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-base font-semibold">
            {inv.editMedicine} —{" "}
            {medicineDisplayName(medicine.brand_name, medicine.strength)}
          </h2>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {t.common.cancel}
          </Button>
        </div>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {error ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            ) : null}

            {canEditMedicine ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {medicineField("brandName", inv.brandName)}
                {medicineField("genericName", inv.genericName)}
                {medicineField("strength", inv.strength)}
                {medicineField("dosageForm", inv.dosageForm)}
                {medicineField("manufacturer", inv.manufacturer)}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="pos-edit-barcode">{inv.barcode}</Label>
                  <div className="flex gap-2">
                    <Input
                      id="pos-edit-barcode"
                      inputMode="numeric"
                      className="min-w-0 flex-1"
                      aria-invalid={Boolean(errors.barcode)}
                      {...register("barcode")}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0 border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800"
                      onClick={() => setScanOpen(true)}
                      aria-label={t.barcode.scan}
                    >
                      <ScanBarcode aria-hidden="true" />
                    </Button>
                  </div>
                  {errors.barcode ? (
                    <p role="alert" className="text-xs text-destructive">
                      {errors.barcode.message}
                    </p>
                  ) : null}
                </div>
                {medicineField("packSize", inv.piecesPerStrip)}
                {medicineField("unit", inv.unit)}
                {medicineField("minStock", inv.minStock, {
                  type: "number",
                  min: "0",
                  step: "1",
                  inputMode: "numeric",
                })}
              </div>
            ) : null}

            {canEditPrices ? (
              <div>
                <h3 className="mb-2 text-sm font-medium">{inv.batches}</h3>
                {batches === null ? (
                  <p className="text-sm text-muted-foreground">…</p>
                ) : batches.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{inv.noBatches}</p>
                ) : (
                  <ul className="space-y-3">
                    {batches.map((batch) => (
                      <li key={batch.id} className="rounded-xl border border-brand-100 bg-background p-3 shadow-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-sm font-semibold">
                            {t.dashboard.batch} {batch.batchNo}
                          </p>
                          <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">
                            {t.pos.inStock.replace("{n}", String(batch.quantityOnHand))}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`pos-edit-batch-${batch.id}-quantity`}>
                              {inv.quantity}
                            </Label>
                            <Input
                              id={`pos-edit-batch-${batch.id}-quantity`}
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              aria-invalid={Boolean(errors.batches?.[batch.id]?.quantity)}
                              {...register(`batches.${batch.id}.quantity`)}
                            />
                            {errors.batches?.[batch.id]?.quantity ? (
                              <p role="alert" className="text-xs text-destructive">
                                {errors.batches?.[batch.id]?.quantity?.message}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`pos-edit-batch-${batch.id}-expiryDate`}>
                              {inv.expiryDate}
                            </Label>
                            <Input
                              id={`pos-edit-batch-${batch.id}-expiryDate`}
                              type="date"
                              aria-invalid={Boolean(errors.batches?.[batch.id]?.expiryDate)}
                              {...register(`batches.${batch.id}.expiryDate`)}
                            />
                            {errors.batches?.[batch.id]?.expiryDate ? (
                              <p role="alert" className="text-xs text-destructive">
                                {errors.batches?.[batch.id]?.expiryDate?.message}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div
                          className={
                            canViewCost
                              ? "mt-3 grid grid-cols-2 gap-3"
                              : "mt-3"
                          }
                        >
                          {canViewCost ? (
                            <div className="flex flex-col gap-2">
                              <Label htmlFor={`pos-edit-batch-${batch.id}-purchasePrice`}>
                                {stripPieces ? inv.purchasePriceStrip : inv.purchasePrice}
                              </Label>
                              <Input
                                id={`pos-edit-batch-${batch.id}-purchasePrice`}
                                type="number"
                                min="0"
                                step="0.01"
                                inputMode="decimal"
                                aria-invalid={Boolean(
                                  errors.batches?.[batch.id]?.purchasePrice,
                                )}
                                {...register(`batches.${batch.id}.purchasePrice`)}
                              />
                              {stripPieces ? (
                                <p className="text-xs text-muted-foreground">
                                  = {formatBDT(entryPriceToPiece(Number(watchedBatches?.[batch.id]?.purchasePrice) || 0, stripPieces))} / {t.pos.piece}
                                </p>
                              ) : null}
                              {errors.batches?.[batch.id]?.purchasePrice ? (
                                <p role="alert" className="text-xs text-destructive">
                                  {errors.batches?.[batch.id]?.purchasePrice?.message}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`pos-edit-batch-${batch.id}-sellingPrice`}>
                              {stripPieces ? inv.sellingPriceStrip : inv.sellingPrice}
                            </Label>
                            <Input
                              id={`pos-edit-batch-${batch.id}-sellingPrice`}
                              type="number"
                              min="0.01"
                              step="0.01"
                              inputMode="decimal"
                              aria-invalid={Boolean(
                                errors.batches?.[batch.id]?.sellingPrice,
                              )}
                              {...register(`batches.${batch.id}.sellingPrice`)}
                            />
                            {stripPieces ? (
                              <p className="text-xs text-muted-foreground">
                                = {formatBDT(entryPriceToPiece(Number(watchedBatches?.[batch.id]?.sellingPrice) || 0, stripPieces))} / {t.pos.piece}
                              </p>
                            ) : null}
                            {errors.batches?.[batch.id]?.sellingPrice ? (
                              <p role="alert" className="text-xs text-destructive">
                                {errors.batches?.[batch.id]?.sellingPrice?.message}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        {confirmRemoveId === batch.id ? (
                          <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                            <p className="text-sm text-destructive">
                              {inv.removeBatchConfirm.replace("{batch}", batch.batchNo)}
                            </p>
                            <div className="mt-2 flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setConfirmRemoveId(null)}
                              >
                                {t.common.cancel}
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isPending}
                                onClick={() => onRemoveBatch(batch)}
                              >
                                {inv.removeBatch}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-3 flex justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setConfirmRemoveId(batch.id)}
                            >
                              <Trash2 aria-hidden="true" />
                              {inv.removeBatch}
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "…" : t.common.save}
            </Button>
          </div>
        </form>
      </div>
    </div>
    {scanOpen ? (
      <BarcodeScannerDialog
        open
        onClose={() => setScanOpen(false)}
        onDetected={(code) => {
          setValue("barcode", code, { shouldDirty: true });
          setScanOpen(false);
        }}
      />
    ) : null}
    </>
  );
}
