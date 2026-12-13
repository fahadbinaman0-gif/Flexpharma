"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, ScanBarcode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarcodeScannerDialog } from "@/components/barcode/barcode-scanner-dialog";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatDateBD } from "@/lib/dates";
import {
  posMedicineEditSchema,
  type PosMedicineEditValues,
} from "@/lib/validation/inventory";
import {
  listBatchesForMedicineAction,
  updatePosMedicineAction,
  type PosBatchRow,
} from "@/lib/server/inventory-actions";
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
}: {
  medicine: MedicineRow;
  canEditMedicine?: boolean;
  canEditPrices?: boolean;
  /** Cost visibility (Feature 8, owner only): without it the batch
  purchase prices are hidden — the dialog edits selling prices
  only, and the server keeps the recorded purchase price. */
  canViewCost?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const [batches, setBatches] = useState<PosBatchRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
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
              sellingPrice: row.sellingPrice,
              // Hidden cost arrives as null: seed 0 so the form
              // still validates, and never send it back — the
              // server keeps the recorded price (see the action).
              purchasePrice: row.purchasePrice ?? 0,
            },
          ]),
        ),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [medicine.id, canEditPrices, getValues, reset]);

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
          formData.set(`batch-${batchId}-sellingPrice`, String(prices.sellingPrice));
          // Cost is sent only when this role may see it: without
          // cost.view the server keeps the recorded purchase price
          // and ignores any submitted value.
          if (canViewCost) {
            formData.set(`batch-${batchId}-purchasePrice`, String(prices.purchasePrice));
          }
        }
      }
      const result = await updatePosMedicineAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t.common.saved);
      onSaved();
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
            {inv.editMedicine} — {medicine.brand_name}
            {medicine.strength ? ` ${medicine.strength}` : ""}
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
                {medicineField("packSize", inv.packSize)}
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
                        <p className="text-sm font-medium">
                          {t.dashboard.batch} {batch.batchNo} ·{" "}
                          {t.inventory.expiresOn.replace(
                            "{date}",
                            formatDateBD(batch.expiryDate),
                          )}{" "}
                          · {t.pos.inStock.replace("{n}", String(batch.quantityOnHand))}
                        </p>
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
                                {inv.purchasePrice}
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
                              {errors.batches?.[batch.id]?.purchasePrice ? (
                                <p role="alert" className="text-xs text-destructive">
                                  {errors.batches?.[batch.id]?.purchasePrice?.message}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`pos-edit-batch-${batch.id}-sellingPrice`}>
                              {inv.sellingPrice}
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
                            {errors.batches?.[batch.id]?.sellingPrice ? (
                              <p role="alert" className="text-xs text-destructive">
                                {errors.batches?.[batch.id]?.sellingPrice?.message}
                              </p>
                            ) : null}
                          </div>
                        </div>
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
