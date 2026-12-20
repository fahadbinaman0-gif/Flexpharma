import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatBDTNumber } from "@/lib/money";
import {
  PLANS,
  PLAN_ORDER,
  formatLimit,
} from "@/lib/subscriptions/plans";
import { getPlanPrices } from "@/lib/server/plan-prices";

/**
 * Pricing page (public). Limits come from plans.ts; prices are the
 * editable platform prices (owner 2026-12-19) with the PLANS
 * fallback. Prices are PROPOSALS — not market-validated — and the
 * page says so plainly.
 */
export async function generateMetadata(): Promise<Metadata> {
  const prices = await getPlanPrices();
  return {
    title: "Pricing — Flexpharma",
    description: `Flexpharma plans for independent retail pharmacies in Bangladesh — Starter ৳${prices.starter} to Business ৳${prices.business}+ per month. Every plan starts with a 14-day free trial.`,
    alternates: { canonical: "/pricing" },
  };
}

export default async function PricingPage() {
  const prices = await getPlanPrices();
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Pricing</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Every plan starts with a 14-day free trial of the full app. Pay by
        bKash or Nagad when you are ready — no interest, no late fee, no
        hidden charge.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Prices below are proposals and may change before launch.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLAN_ORDER.map((key) => {
          const plan = PLANS[key];
          return (
            <Card key={key} className={key === "standard" ? "border-primary" : undefined}>
              <CardHeader>
                <CardTitle>{plan.name}</CardTitle>
                <CardDescription>{plan.tagline}</CardDescription>
                <p className="pt-2 text-3xl font-bold tracking-tight">
                  {plan.priceNote ? `${plan.priceNote} ` : ""}৳
                  {formatBDTNumber(prices[key])}
                  <span className="text-base font-normal text-muted-foreground">
                    /month
                  </span>
                </p>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                    <span>
                      {formatLimit(plan.maxUsers)} user
                      {plan.maxUsers === 1 ? "" : "s"}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                    <span>
                      {formatLimit(plan.maxMedicines)} medicines
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                    <span>
                      {plan.maxBranches === null
                        ? "Unlimited branches"
                        : plan.maxBranches === 1
                          ? "1 branch"
                          : `Up to ${plan.maxBranches} branches`}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
                    <span>
                      Stock, purchases, POS, expenses and reports included
                    </span>
                  </li>
                </ul>
                <Button className="mt-6 w-full" asChild>
                  <Link href="/register">Start free trial</Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        The Business price is a starting price — the final price is agreed
        per pharmacy. Yearly pricing is not set yet. Questions? See the{" "}
        <Link href="/faq" className="font-medium text-brand-700">
          FAQ
        </Link>{" "}
        or{" "}
        <Link href="/contact" className="font-medium text-brand-700">
          contact us
        </Link>
        .
      </p>
    </div>
  );
}
