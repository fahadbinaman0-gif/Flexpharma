"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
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
  adjustmentSchema,
  type AdjustmentFormValues,
} from "@/lib/validation/inventory";
import { adjustStockAction } from "@/lib/server/inventory-actions";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Manual stock adjustment (Phase 3). Only ADJUSTMENT_IN,
 * ADJUSTMENT_OUT, DAMAGE and EXPIRED are offered here — purchase and
 * sale movements are created by their own phases and cannot be forged
 * through this form. Every adjustment is a ledger entry; stock is
 * never edited silently. Every adjustment also carries a REASON from
 * the fixed list (migration 0043) — required in the form and again
 * server-side in the adjust_stock() RPC — so the movement history
 * shows why stock changed.
 */
export function AdjustmentForm({ batchId }: { batchId: string }) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      batchId,
      type: "ADJUSTMENT_IN",
      quantity: 1,
      // No reason pre-selected: the placeholder option ("") must be
      // replaced by a real pick, and the resolver refuses "" until
      // then. The cast is only for the un-picked state.
      reason: "" as AdjustmentFormValues["reason"],
      note: "",
    },
  });

  const onSubmit = (values: AdjustmentFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, String(value ?? ""));
      }
      const result = await adjustStockAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects back to the batch page.
    });
  };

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
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="type" className={PREMIUM_LABEL}>{inv.adjustmentType}</Label>
          <PremiumSelect
            id="type"
            className={PREMIUM_INPUT}
            {...register("type")}
          >
            <option value="ADJUSTMENT_IN">{inv.addStock}</option>
            <option value="ADJUSTMENT_OUT">{inv.removeStock}</option>
            <option value="DAMAGE">{inv.damage}</option>
            <option value="EXPIRED">{inv.expiredStock}</option>
          </PremiumSelect>
          {errors.type ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.type.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="quantity" className={PREMIUM_LABEL}>{inv.quantity}</Label>
          <Input className={PREMIUM_INPUT}
            id="quantity"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            aria-invalid={Boolean(errors.quantity)}
            {...register("quantity")}
          />
          {errors.quantity ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.quantity.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="reason" className={PREMIUM_LABEL}>{inv.adjustmentReason}</Label>
          <PremiumSelect
            id="reason"
            className={PREMIUM_INPUT}
            aria-invalid={Boolean(errors.reason)}
            {...register("reason")}
          >
            <option value="">{inv.chooseReason}</option>
            <option value="damage">{inv.adjustmentReasonDamage}</option>
            <option value="theft">{inv.adjustmentReasonTheft}</option>
            <option value="expiry">{inv.adjustmentReasonExpiry}</option>
            <option value="count_correction">
              {inv.adjustmentReasonCountCorrection}
            </option>
            <option value="other">{inv.adjustmentReasonOther}</option>
          </PremiumSelect>
          {errors.reason ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.reason.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="note" className={PREMIUM_LABEL}>{inv.note}</Label>
          <Input className={PREMIUM_INPUT} id="note" {...register("note")} />
        </div>
      </div>

      <Button type="submit" className={PREMIUM_SUBMIT} disabled={isPending}>
        {isPending ? "…" : inv.adjustStock}
      </Button>
    </form>
  );
}
