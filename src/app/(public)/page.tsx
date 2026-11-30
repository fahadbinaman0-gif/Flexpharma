import Link from "next/link";
import {
  Boxes,
  Calculator,
  ClipboardList,
  Receipt,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const MODULES = [
  {
    icon: Boxes,
    title: "Batch-wise stock",
    body: "Every medicine tracked by batch and expiry date. The oldest batch is suggested first, and expired stock can never be sold by mistake.",
  },
  {
    icon: ShoppingCart,
    title: "Purchases and suppliers",
    body: "Record purchases from your suppliers, keep track of what you still owe, and let confirmed purchases update your stock automatically.",
  },
  {
    icon: Receipt,
    title: "POS and invoices",
    body: "Sell from a simple point-of-sale screen. Stock is deducted at once, invoices are numbered, and you can print a thermal or A4 invoice.",
  },
  {
    icon: ClipboardList,
    title: "Expiry and expenses",
    body: "See what expires in 90, 60 or 30 days, and record daily expenses — rent, salaries, transport — in one place.",
  },
  {
    icon: Calculator,
    title: "Honest reports",
    body: "Daily and monthly sales, stock value, supplier balances and profit. Sales revenue is never called profit: cost and expenses are shown separately.",
  },
  {
    icon: ShieldCheck,
    title: "Separate and secure",
    body: "Each pharmacy's data is separate from every other pharmacy's. Owners, managers and staff each see only what their role allows.",
  },
];

/**
 * Landing page (public). Plain statements about what the app does —
 * no claims about approvals, certifications or results we cannot show.
 * Prices live on /pricing; the trial is 14 days, started automatically
 * when a pharmacy is created.
 */
export default function LandingPage() {
  return (
    <div>
      <section className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Manage Your Pharmacy. Simplify Your Business.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          PharmacyOS BD is a simple management app for independent retail
          pharmacies in Bangladesh — batch-wise stock, expiry alerts,
          purchases, POS sales, expenses and honest reports. In Bangla and
          English, priced in taka.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" asChild>
            <Link href="/register">Start your 14-day free trial</Link>
          </Button>
          <Button size="lg" variant="secondary" asChild>
            <Link href="/pricing">See pricing</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          No card needed to start. Pay by bKash or Nagad when you are ready —
          no interest, no hidden charges.
        </p>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight">What you get</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title}>
                <CardHeader>
                  <Icon className="size-5 text-brand-700" aria-hidden="true" />
                  <CardTitle className="mt-2 text-base">
                    {item.title}
                  </CardTitle>
                  <CardDescription>{item.body}</CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="border-t bg-muted/40">
        <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight">
            How the trial works
          </h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            <li className="rounded-lg border bg-background p-5">
              <p className="font-medium">1. Create your account</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Register, confirm your email, and add your pharmacy. Your
                14-day trial starts automatically.
              </p>
            </li>
            <li className="rounded-lg border bg-background p-5">
              <p className="font-medium">2. Use everything for 14 days</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The trial includes the full app — add medicines, record
                purchases, sell from the POS, see your reports.
              </p>
            </li>
            <li className="rounded-lg border bg-background p-5">
              <p className="font-medium">3. Pay when you are ready</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Send your payment by bKash or Nagad from Settings. Our team
                verifies it and your plan runs for 30 days.
              </p>
            </li>
          </ol>
          <div className="mt-8">
            <Button size="lg" asChild>
              <Link href="/register">Start your 14-day free trial</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
