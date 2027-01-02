"use client";

import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PREMIUM_INPUT,
  PREMIUM_LABEL,
  PREMIUM_SUBMIT,
} from "@/components/inventory/premium-styles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExpiryMonthYearField } from "@/components/inventory/expiry-month-year-field";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { batchSchema, type BatchFormValues } from "@/lib/validation/inventory";
import { addBatchAction } from "@/lib/server/inventory-actions";
import { formatBDT } from "@/lib/money";
import { entryPriceToPiece, piecesPerStrip } from "@/lib/strip-pricing";
import type { BranchRow, MedicineRow } from "@/lib/supabase/database.types";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Add-batch form (Phase 3). The batch is created with its initial
 * stock through the add_batch RPC: the stock lands in the ledger as
 * an ADJUSTMENT_IN movement, so the batch quantity always equals the
 * sum of its movements. Prices are NUMERIC in the database.
 */
export function BatchForm({
  medicines,
  branches,
  preselectedMedicineId,
}: {
  medicines: MedicineRow[];
  branches: BranchRow[];
  preselectedMedicineId?: string;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<BatchFormValues>({
    resolver: zodResolver(batchSchema),
    defaultValues: {
      medicineId: preselectedMedicineId ?? "",
      branchId: branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      batchNo: "",
      expiryDate: "",
      purchasePrice: 0,
      sellingPrice: 0,
      quantity: 1,
    },
  });

  const onSubmit = (values: BatchFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      const pieces = piecesPerStrip(
        medicines.find((m) => m.id === values.medicineId)?.pack_size,
      );
      for (const [key, value] of Object.entries(values)) {
        // Strip entry: typed strip price stored per piece.
        const stored =
          key === "purchasePrice" || key === "sellingPrice"
            ? entryPriceToPiece(Number(value), pieces)
            : value;
        formData.set(key, String(stored));
      }
      const result = await addBatchAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the inventory page.
    });
  };

  const field = (
    id: keyof BatchFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className={PREMIUM_LABEL}>{label}</Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  // Strip entry (owner 2026-12-20): prices typed per strip when
  // pieces-per-strip is known, per-piece equivalent underneath.
  const watchedMedicineId = useWatch({ control, name: "medicineId" });
  const watchedSellingPrice = useWatch({ control, name: "sellingPrice" });
  const watchedPurchasePrice = useWatch({ control, name: "purchasePrice" });
  const stripPieces = piecesPerStrip(
    medicines.find((m) => m.id === watchedMedicineId)?.pack_size,
  );
  const inv = t.inventory;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex min-w-0 flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {field(
          "medicineId",
          inv.medicine,
          <PremiumSelect
            id="medicineId"
            aria-invalid={Boolean(errors.medicineId)}
            className={PREMIUM_INPUT}
            {...register("medicineId")}
          >
            <option value="">{t.purchases.selectMedicine}</option>
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {medicineDisplayName(m.brand_name, m.strength)}
              </option>
            ))}
          </PremiumSelect>,
        )}
        {field(
          "branchId",
          inv.branch,
          <PremiumSelect
            id="branchId"
            aria-invalid={Boolean(errors.branchId)}
            className={PREMIUM_INPUT}
            {...register("branchId")}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </PremiumSelect>,
        )}
        {field(
          "batchNo",
          inv.batchNo,
          <Input className={PREMIUM_INPUT} id="batchNo" aria-invalid={Boolean(errors.batchNo)} {...register("batchNo")} />,
        )}
        {field(
          "expiryDate",
          inv.expiryDate,
          <Controller
            name="expiryDate"
            control={control}
            render={({ field: { value, onChange } }) => (
              <ExpiryMonthYearField
                id="expiryDate"
                value={value}
                onChange={onChange}
                ariaInvalid={Boolean(errors.expiryDate)}
              />
            )}
          />,
        )}
        {field(
          "purchasePrice",
          stripPieces ? inv.purchasePriceStrip : inv.purchasePrice,
          <>
            <Input className={PREMIUM_INPUT} id="purchasePrice" type="number" min="0" step="0.01" inputMode="decimal" {...register("purchasePrice")} />
            {stripPieces ? (
              <p className="text-xs text-muted-foreground">
                = {formatBDT(entryPriceToPiece(Number(watchedPurchasePrice) || 0, stripPieces))} / {t.pos.piece}
              </p>
            ) : null}
          </>,
        )}
        {field(
          "sellingPrice",
          stripPieces ? inv.sellingPriceStrip : inv.sellingPrice,
          <>
            <Input className={PREMIUM_INPUT} id="sellingPrice" type="number" min="0" step="0.01" inputMode="decimal" {...register("sellingPrice")} />
            {stripPieces ? (
              <p className="text-xs text-muted-foreground">
                = {formatBDT(entryPriceToPiece(Number(watchedSellingPrice) || 0, stripPieces))} / {t.pos.piece}
              </p>
            ) : null}
          </>,
        )}
        {field(
          "quantity",
          inv.quantity,
          <Input className={PREMIUM_INPUT} id="quantity" type="number" min="1" step="1" inputMode="numeric" {...register("quantity")} />,
        )}
      </div>

      <Button type="submit" className={PREMIUM_SUBMIT} disabled={isPending}>
        {isPending ? "…" : inv.addBatch}
      </Button>
    </form>
  );
}
