"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  purchasePaymentSchema,
  type PurchasePaymentFormValues,
} from "@/lib/validation/purchases";
import { recordPurchasePaymentAction } from "@/lib/server/purchase-actions";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Record a payment against a confirmed purchase (Phase 4).
 * Methods: cash, bKash, Nagad, card, other. No real payment gateway
 * in the MVP — the payment is a record, and the due falls by the
 * amount. Overpayment is refused by the database RPC.
 */
export function PurchasePaymentForm({ purchaseId }: { purchaseId: string }) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PurchasePaymentFormValues>({
    resolver: zodResolver(purchasePaymentSchema),
    defaultValues: {
      purchaseId,
      method: "cash",
      amount: 0,
      note: "",
    },
  });

  const onSubmit = (values: PurchasePaymentFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, String(value ?? ""));
      }
      const result = await recordPurchasePaymentAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects back to the purchase page.
    });
  };

  const p = t.purchases;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <input type="hidden" {...register("purchaseId")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="method">{p.paymentMethod}</Label>
          <PremiumSelect
            id="method"
            className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm"
            {...register("method")}
          >
            <option value="cash">{p.cash}</option>
            <option value="bkash">{p.bkash}</option>
            <option value="nagad">{p.nagad}</option>
            <option value="card">{p.card}</option>
            <option value="other">{p.other}</option>
          </PremiumSelect>
          {errors.method ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.method.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">{p.amount}</Label>
          <Input
            id="amount"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            aria-invalid={Boolean(errors.amount)}
            {...register("amount")}
          />
          {errors.amount ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.amount.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="note">{p.note}</Label>
          <Input id="note" {...register("note")} />
        </div>
      </div>

      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : p.recordPayment}
      </Button>
    </form>
  );
}
