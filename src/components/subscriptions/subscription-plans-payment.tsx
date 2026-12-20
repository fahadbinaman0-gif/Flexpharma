"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { SubscriptionPaymentForm } from "@/components/subscriptions/subscription-payment-form";
import {
  PLANS,
  PLAN_ORDER,
  defaultPlanPrices,
  type PlanPrices,
} from "@/lib/subscriptions/plans";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";

/**
 * Plans + payment (owner, 2026-12-18): the 4 plans as clean
 * selectable cards — current plan marked, tapping a card fills the
 * payment form below with that plan and its price. Limits come
 * from PLANS; prices are the editable platform prices (owner
 * 2026-12-19), passed in with the PLANS fallback.
 */
export function SubscriptionPlansPayment({
  currentPlan,
  prices = defaultPlanPrices(),
}: {
  currentPlan: SubscriptionPlan | null;
  prices?: PlanPrices;
}) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<SubscriptionPlan>(
    currentPlan ?? "starter",
  );

  const taglines: Record<SubscriptionPlan, string> = {
    starter: t.landing.planTaglineStarter,
    standard: t.landing.planTaglineStandard,
    professional: t.landing.planTaglineProfessional,
    business: t.landing.planTaglineBusiness,
  };

  const limitLine = (plan: SubscriptionPlan) => {
    const limits = PLANS[plan];
    const part = (value: number | null, label: string) =>
      `${value === null ? t.subscription.unlimited : value.toLocaleString("en-BD")} ${label}`;
    return [
      part(limits.maxUsers, t.subscription.usersLabel),
      part(limits.maxMedicines, t.subscription.medicinesLabel),
      part(
        limits.maxBranches,
        limits.maxBranches === 1
          ? t.subscription.branchLabel
          : t.subscription.branchesLabel,
      ),
    ].join(" · ");
  };

  const steps = [
    t.subscription.stepPay,
    t.subscription.stepSubmit,
    t.subscription.stepVerify,
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="mb-2.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t.subscription.plansTitle}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PLAN_ORDER.map((key) => {
            const plan = PLANS[key];
            const isCurrent = key === currentPlan;
            const isSelected = key === selected;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                aria-pressed={isSelected}
                className={cn(
                  "rounded-2xl border bg-card p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
                  isSelected
                    ? "border-brand-600 ring-1 ring-brand-600"
                    : "border-border",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{plan.name}</span>
                  {isCurrent ? (
                    <span className="shrink-0 rounded-full bg-brand-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {t.subscription.currentPlan}
                    </span>
                  ) : isSelected ? (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                  ) : null}
                </span>
                <span className="mt-1.5 block">
                  <span className="text-2xl font-bold tabular-nums">
                    ৳{prices[key].toLocaleString("en-BD")}
                    {plan.priceNote ? "+" : ""}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t.subscription.perMonth}
                  </span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  {taglines[key]}
                </span>
                <span className="mt-2 block text-xs font-medium tabular-nums">
                  {limitLine(key)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="mb-2.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t.subscription.payTitle}
        </h3>
        <Card>
          <CardContent className="p-4">
            <ol className="mb-4 flex flex-col gap-2">
              {steps.map((step, index) => (
                <li key={step} className="flex items-center gap-2.5 text-sm">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <SubscriptionPaymentForm selectedPlan={selected} prices={prices} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
