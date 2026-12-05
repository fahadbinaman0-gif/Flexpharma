"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitSubscriptionPaymentAction } from "@/lib/server/subscription-actions";
import { PLANS } from "@/lib/subscriptions/plans";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Submit a manual subscription payment (Step 4, pharmacy side).
 * The pharmacy pays by bKash / Nagad / bank outside the app, then
 * submits the plan, the amount and the transaction ID here. A
 * platform admin verifies it before the subscription activates.
 * Prices shown are the Phase 8 proposal — not yet market-validated.
 */
const formSchema = z.object({
  plan: z.enum(["starter", "standard", "professional", "business"]),
  amount: z
    .union([z.string(), z.number()])
    .transform((value) => (typeof value === "number" ? value : Number(value)))
    .refine((value) => Number.isFinite(value) && value > 0, {
      message: "Enter an amount more than zero",
    })
    .refine((value) => Math.round(value * 100) === value * 100, {
      message: "Use at most 2 decimal places",
    }),
  method: z.enum(["bkash", "nagad", "bank", "other"]),
  trxId: z.string().trim().min(1, "Enter the transaction ID").max(100),
  note: z.string().trim().max(500).optional(),
});

type FormValues = z.input<typeof formSchema>;

const PLAN_PRICES: Record<FormValues["plan"], string> = {
  starter: "৳499 / month",
  standard: "৳799 / month",
  professional: "৳1,499 / month",
  business: "৳2,499+ / month",
};

export function SubscriptionPaymentForm() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      plan: "starter",
      amount: 499,
      method: "bkash",
      trxId: "",
      note: "",
    },
  });

  const onSubmit = (values: FormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, String(value ?? ""));
      }
      const result = await submitSubscriptionPaymentAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects back to Settings.
    });
  };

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

      <p className="text-sm leading-relaxed text-muted-foreground">
        {t.subscription.payNoteStart} Starter {PLAN_PRICES.starter}, Standard{" "}
        {PLAN_PRICES.standard}, Professional {PLAN_PRICES.professional},
        Business {PLAN_PRICES.business}.
      </p>

      {/*
        Where to send the money (user, 2026-12-04): 01862685903 is
        his bKash AND Nagad number (also the public contact number).
        Without this the customer had the TrxID form but no number
        to pay to. Bank details were not given — bKash/Nagad only.
      */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm">
        <span className="font-medium text-brand-800">
          {t.subscription.payToLabel}
        </span>
        <a
          href="tel:+8801862685903"
          className="text-base font-bold tracking-wide text-brand-800 underline underline-offset-2"
        >
          01862685903
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="plan">{t.subscription.plan}</Label>
          <select
            id="plan"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("plan", {
              // The amount follows the selected plan (user, 2026-12-05):
              // picking Professional must fill ৳1,499, not leave the
              // previous plan's amount (e.g. Starter's ৳499) behind.
              // The user can still edit the amount afterwards.
              onChange: (event: ChangeEvent<HTMLSelectElement>) => {
                setValue(
                  "amount",
                  PLANS[event.target.value as SubscriptionPlan]
                    .priceMonthly,
                );
              },
            })}
          >
            <option value="starter">Starter — ৳499 / month</option>
            <option value="standard">Standard — ৳799 / month</option>
            <option value="professional">Professional — ৳1,499 / month</option>
            <option value="business">Business — ৳2,499+ / month</option>
          </select>
          {errors.plan ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.plan.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">{t.subscription.amountPaid}</Label>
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="method">{t.pos.paymentMethod}</Label>
          <select
            id="method"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("method")}
          >
            <option value="bkash">{t.purchases.bkash}</option>
            <option value="nagad">{t.purchases.nagad}</option>
            <option value="bank">{t.subscription.bank}</option>
            <option value="other">{t.purchases.other}</option>
          </select>
          {errors.method ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.method.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="trxId">{t.subscription.trxId}</Label>
          <Input
            id="trxId"
            aria-invalid={Boolean(errors.trxId)}
            {...register("trxId")}
          />
          {errors.trxId ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.trxId.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="note">{t.expenses.note}</Label>
          <Input id="note" {...register("note")} />
        </div>
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : t.subscription.submitPayment}
      </Button>
    </form>
  );
}
