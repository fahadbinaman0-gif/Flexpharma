"use client";

import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  duePaymentSchema,
  type DuePaymentFormValues,
} from "@/lib/validation/customers";
import { recordDuePaymentAction } from "@/lib/server/customer-actions";
import { formatBDT } from "@/lib/money";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Record a due payment against a completed customer sale (Phase 16
 * part 2, baki). No real payment gateway in the MVP — the payment is
 * a record, and the due falls by the amount. Overpayment is refused
 * by the database RPC.
 */
export function DuePaymentForm({
  saleId,
  due,
}: {
  saleId: string;
  due: number;
}) {
  const { t } = useLanguage();
  // Several due forms can share one page (customer open dues), so
  // field ids must be unique per instance for labels to work.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DuePaymentFormValues>({
    resolver: zodResolver(duePaymentSchema),
    defaultValues: {
      saleId,
      method: "cash",
      amount: due,
      note: "",
    },
  });

  const onSubmit = (values: DuePaymentFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, String(value ?? ""));
      }
      const result = await recordDuePaymentAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects back to the sale page.
    });
  };

  const p = t.customers;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <input type="hidden" {...register("saleId")} />
      <p className="text-sm text-muted-foreground">
        {p.dueLeft}{" "}
        <span className="font-semibold tabular-nums text-destructive">
          {formatBDT(due)}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`due-amount-${uid}`}>{p.amount}</Label>
          <Input
            id={`due-amount-${uid}`}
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
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`due-method-${uid}`}>{p.paymentMethod}</Label>
          <PremiumSelect
            id={`due-method-${uid}`}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("method")}
          >
            <option value="cash">{t.purchases.cash}</option>
            <option value="bkash">{t.purchases.bkash}</option>
            <option value="nagad">{t.purchases.nagad}</option>
            <option value="card">{t.purchases.card}</option>
            <option value="other">{t.purchases.other}</option>
          </PremiumSelect>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`due-note-${uid}`}>{p.note}</Label>
        <Input id={`due-note-${uid}`} {...register("note")} />
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : p.recordDuePayment}
      </Button>
    </form>
  );
}
