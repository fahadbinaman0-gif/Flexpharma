"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { useLanguage } from "@/lib/i18n/language-context";
import {
  batchPriceSchema,
  type BatchPriceFormValues,
} from "@/lib/validation/inventory";
import { updateBatchPriceAction } from "@/lib/server/inventory-actions";
import { formatBDT } from "@/lib/money";
import {
  entryPriceToPiece,
  piecePriceToEntry,
  piecesPerStrip,
} from "@/lib/strip-pricing";

/**
 * Change a batch's selling price — the price POS charges for that
 * batch. A batch added without a price shows ৳0.00 at POS; this is
 * how its price is set afterwards. Only a price above ৳0 is
 * accepted. Past sales are never touched: the price is read at
 * sale time.
 */
export function BatchPriceForm({
  batchId,
  currentPrice,
  packSize,
}: {
  batchId: string;
  currentPrice: number;
  packSize?: string | null;
}) {
  // Strip entry when pieces-per-strip is known (owner 2026-12-20).
  const stripPieces = piecesPerStrip(packSize);
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<BatchPriceFormValues>({
    resolver: zodResolver(batchPriceSchema),
    defaultValues: {
      batchId,
      sellingPrice: piecePriceToEntry(currentPrice, stripPieces),
    },
  });

  const onSubmit = (values: BatchPriceFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        const stored =
          key === "sellingPrice"
            ? entryPriceToPiece(Number(value), stripPieces)
            : value;
        formData.set(key, String(stored ?? ""));
      }
      const result = await updateBatchPriceAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects back to the batch page.
    });
  };

  const watchedSellingPrice = useWatch({ control, name: "sellingPrice" });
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

      <input type="hidden" {...register("batchId")} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="sellingPrice" className={PREMIUM_LABEL}>{stripPieces ? inv.sellingPriceStrip : inv.sellingPrice}</Label>
        <Input className={PREMIUM_INPUT}
          id="sellingPrice"
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          aria-invalid={Boolean(errors.sellingPrice)}
          {...register("sellingPrice")}
        />
        {stripPieces ? (
          <p className="text-xs text-muted-foreground">
            = {formatBDT(entryPriceToPiece(Number(watchedSellingPrice) || 0, stripPieces))} / {t.pos.piece}
          </p>
        ) : null}
        {errors.sellingPrice ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.sellingPrice.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" className={PREMIUM_SUBMIT} disabled={isPending}>
        {isPending ? "…" : t.common.save}
      </Button>
    </form>
  );
}
