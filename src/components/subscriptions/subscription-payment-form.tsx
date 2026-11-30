"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitSubscriptionPaymentAction } from "@/lib/server/subscription-actions";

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
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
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
          className="flex gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <p className="text-sm leading-relaxed text-muted-foreground">
        Pay by bKash, Nagad or bank, then submit the transaction ID here. The
        subscription activates after the payment is verified. Proposed prices:
        Starter {PLAN_PRICES.starter}, Standard {PLAN_PRICES.standard},
        Professional {PLAN_PRICES.professional}, Business{" "}
        {PLAN_PRICES.business}.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="plan">Plan</Label>
          <select
            id="plan"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("plan")}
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
          <Label htmlFor="amount">Amount paid (৳)</Label>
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
          <Label htmlFor="method">Payment method</Label>
          <select
            id="method"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("method")}
          >
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
            <option value="bank">Bank transfer</option>
            <option value="other">Other</option>
          </select>
          {errors.method ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.method.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="trxId">Transaction ID</Label>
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
          <Label htmlFor="note">Note (optional)</Label>
          <Input id="note" {...register("note")} />
        </div>
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : "Submit payment"}
      </Button>
    </form>
  );
}
