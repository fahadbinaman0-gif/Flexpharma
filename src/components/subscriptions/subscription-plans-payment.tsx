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
        <h3 className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground"><span aria-hidden="true" className="size-1.5 rounded-full bg-gradient-to-br from-brand-500 to-teal-500" />{t.subscription.plansTitle}<span aria-hidden="true" className="h-px min-w-0 flex-1 bg-gradient-to-r from-brand-200/80 to-transparent dark:from-brand-800/70" />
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
                  "relative min-w-0 overflow-hidden rounded-[1.25rem] border bg-[linear-gradient(160deg,#ffffff_0%,#ffffff_55%,#f4f8fb_100%)] p-4 text-left shadow-[0_10px_28px_-16px_rgb(10_43_67/0.30)] transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-18px_rgb(10_43_67/0.38)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:scale-[0.99] dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/60",
                  isSelected
                    ? "border-brand-500 shadow-[0_18px_38px_-18px_rgb(11_85_120/0.55)] ring-2 ring-brand-500/70"
                    : "border-slate-200/80 dark:border-white/10",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[15px] font-bold tracking-[-0.01em]">{plan.name}</span>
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
                  <span className="text-[26px] font-bold leading-none tracking-[-0.02em] tabular-nums">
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
        <h3 className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground"><span aria-hidden="true" className="size-1.5 rounded-full bg-gradient-to-br from-brand-500 to-teal-500" />{t.subscription.payTitle}<span aria-hidden="true" className="h-px min-w-0 flex-1 bg-gradient-to-r from-brand-200/80 to-transparent dark:from-brand-800/70" />
        </h3>
        <Card className="overflow-hidden rounded-[1.25rem] border-slate-200/70 shadow-[0_14px_34px_-20px_rgb(10_43_67/0.38)] dark:border-white/10">
          <CardContent className="p-4 sm:p-5">
            <ol className="mb-5 grid gap-2 sm:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step} className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm font-medium ring-1 ring-inset ring-slate-200/60 dark:bg-white/5 dark:ring-white/10">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-teal-600 text-xs font-bold text-white shadow-sm">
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
