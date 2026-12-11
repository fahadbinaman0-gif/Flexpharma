import type { Metadata } from "next";

/**
 * Terms of service — DRAFT. This page describes the service as it works
 * today. It must be reviewed by a qualified professional before launch,
 * and the draft notice below must stay until that review happens.
 */
export const metadata: Metadata = {
  title: "Terms of Service — Flexpharma",
  description: "Read Flexpharma's terms of service.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Terms of service</h1>
      <p className="mt-4 rounded-2xl border border-brand-100 bg-muted/40 p-4 text-sm">
        Draft — this page is a draft. It must be reviewed by a qualified
        professional before launch.
      </p>

      <h2 className="mt-8 text-xl font-medium">What Flexpharma is</h2>
      <p className="mt-2 text-muted-foreground">
        Flexpharma is a business management tool for independent retail
        pharmacies in Bangladesh: inventory, purchases, sales, expenses and
        reports. It is not a medical system. It does not give medical
        advice, does not diagnose or prescribe, and does not claim DGDA
        approval or certification, or any Shariah certification.
      </p>

      <h2 className="mt-8 text-xl font-medium">Your responsibilities</h2>
      <p className="mt-2 text-muted-foreground">
        You are responsible for the accuracy of the records you enter, for
        keeping your login details safe, and for following Bangladesh law
        that applies to your pharmacy — including which medicines may be
        sold, how records must be kept, and who may dispense them. If you
        are unsure about a legal requirement, ask a qualified pharmacy or
        legal professional.
      </p>

      <h2 className="mt-8 text-xl font-medium">Trial and payment</h2>
      <p className="mt-2 text-muted-foreground">
        Creating a pharmacy starts a 14-day free trial. To continue after
        the trial, pay by bKash or Nagad and submit the transaction ID from
        Settings; our team verifies it manually and your plan then runs for
        30 days. There is no interest, no late-payment interest and no
        hidden charge. Prices shown on the pricing page are proposals and
        may change before launch.
      </p>

      <h2 className="mt-8 text-xl font-medium">Ending your plan</h2>
      <p className="mt-2 text-muted-foreground">
        You can stop renewing at any time — your plan ends on its end date
        and there is no cancellation fee. We may suspend an account that
        misuses the service, breaks the law, or harms other users.
      </p>

      <h2 className="mt-8 text-xl font-medium">Availability and liability</h2>
      <p className="mt-2 text-muted-foreground">
        We aim to keep the service available, but we cannot promise it will
        never be interrupted. Keep your own copies of records your business
        depends on. To the extent the law allows, our liability is limited
        to the subscription amount you paid for the current period.
      </p>
    </div>
  );
}
