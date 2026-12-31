"use client";

import { useEffect, useState, useTransition, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitSubscriptionPaymentAction } from "@/lib/server/subscription-actions";
import {
  PLANS,
  defaultPlanPrices,
  type PlanPrices,
} from "@/lib/subscriptions/plans";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";
import { useLanguage } from "@/lib/i18n/language-context";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Submit a manual subscription payment (Step 4, pharmacy side).
 * The pharmacy pays by bKash / Nagad / bank outside the app, then
 * submits the plan, the amount and the transaction ID here. A
 * platform admin verifies it before the subscription activates.
 * Prices shown are the Phase 8 proposal — not yet market-validated.
 */
const PLAN_ORDER_OPTIONS: SubscriptionPlan[] = [
  "starter",
  "standard",
  "professional",
  "business",
];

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

export function SubscriptionPaymentForm({
  selectedPlan,
  prices = defaultPlanPrices(),
}: {
  /** Plan picked on the plan cards above; syncs plan + amount. */
  selectedPlan?: SubscriptionPlan;
  /** Editable platform prices (owner 2026-12-19), PLANS fallback. */
  prices?: PlanPrices;
}) {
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
      plan: selectedPlan ?? "starter",
      amount: prices[selectedPlan ?? "starter"],
      method: "bkash",
      trxId: "",
      note: "",
    },
  });

  // A plan card tap above fills this form's plan and amount.
  useEffect(() => {
    if (!selectedPlan) return;
    setValue("plan", selectedPlan);
    setValue("amount", prices[selectedPlan]);
  }, [selectedPlan, prices, setValue]);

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


      {/*
        Where to send the money (user, 2026-12-04): 01862685903 is
        his bKash AND Nagad number (also the public contact number).
        Without this the customer had the TrxID form but no number
        to pay to. Bank details were not given — bKash/Nagad only.
      */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-transparent bg-[linear-gradient(120deg,#06283d_0%,#0b5578_55%,#0d7a6e_115%)] p-4 text-sm text-white shadow-[0_14px_30px_-18px_rgb(6_40_61/0.65)]">
        <span className="font-medium text-white/85">
          {t.subscription.payToLabel}
        </span>
        <a
          href="tel:+8801862685903"
          className="rounded-full bg-white/95 px-3 py-1 text-base font-bold tracking-wide text-[#0b5578] shadow-sm"
        >
          01862685903
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="plan">{t.subscription.plan}</Label>
          <PremiumSelect
            id="plan"
            className="flex h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-background px-3 py-2 text-sm shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 dark:border-white/10"
            {...register("plan", {
              // The amount follows the selected plan (user, 2026-12-05):
              // picking Professional must fill its price, not leave the
              // previous plan's amount behind.
              // The user can still edit the amount afterwards.
              onChange: (event: ChangeEvent<HTMLSelectElement>) => {
                setValue(
                  "amount",
                  prices[event.target.value as SubscriptionPlan],
                );
              },
            })}
          >
            {PLAN_ORDER_OPTIONS.map((plan) => (
              <option key={plan} value={plan}>
                {PLANS[plan].name} — ৳{prices[plan].toLocaleString("en-BD")}
                {PLANS[plan].priceNote ? "+" : ""} / month
              </option>
            ))}
          </PremiumSelect>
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
            className="h-11 min-w-0 rounded-xl shadow-sm"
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
          <PremiumSelect
            id="method"
            className="flex h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-background px-3 py-2 text-sm shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 dark:border-white/10"
            {...register("method")}
          >
            <option value="bkash">{t.purchases.bkash}</option>
            <option value="nagad">{t.purchases.nagad}</option>
            <option value="bank">{t.subscription.bank}</option>
            <option value="other">{t.purchases.other}</option>
          </PremiumSelect>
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
            className="h-11 min-w-0 rounded-xl shadow-sm"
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
          <Input id="note" className="h-11 min-w-0 rounded-xl shadow-sm" {...register("note")} />
        </div>
      </div>

      <Button type="submit" className="h-11 w-full rounded-xl bg-gradient-to-r from-brand-700 to-teal-600 font-bold shadow-[0_12px_24px_-12px_rgb(11_85_120/0.70)] hover:from-brand-800 hover:to-teal-700 sm:w-auto sm:min-w-52" disabled={isPending}>
        {isPending ? "…" : t.subscription.submitPayment}
      </Button>
    </form>
  );
}
