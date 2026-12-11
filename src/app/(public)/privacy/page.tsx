import type { Metadata } from "next";

/**
 * Privacy policy — DRAFT. This page describes what the app actually
 * does today. It must be reviewed by a qualified professional before
 * launch, and the draft notice below must stay until that review
 * happens.
 */
export const metadata: Metadata = {
  title: "Privacy Policy — Flexpharma",
  description: "Read Flexpharma's privacy policy.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-4 rounded-2xl border border-brand-100 bg-muted/40 p-4 text-sm">
        Draft — this page is a draft. It must be reviewed by a qualified
        professional before launch.
      </p>

      <h2 className="mt-8 text-xl font-medium">What we collect</h2>
      <p className="mt-2 text-muted-foreground">
        To run your pharmacy account we store: your name, email address and
        phone number; your pharmacy&apos;s name, phone number and address;
        and the business records you enter — medicines, batches, purchases,
        sales, expenses and reports. We do not collect medical records,
        prescriptions or patient health information, and the app is not
        designed to store them.
      </p>

      <h2 className="mt-8 text-xl font-medium">Where your data is stored</h2>
      <p className="mt-2 text-muted-foreground">
        Your data is stored in a Supabase PostgreSQL database in the
        Singapore region, protected by login and by row-level access rules
        that keep each pharmacy&apos;s data separate from every other
        pharmacy&apos;s.
      </p>

      <h2 className="mt-8 text-xl font-medium">Who can see your data</h2>
      <p className="mt-2 text-muted-foreground">
        Only the members of your own pharmacy can see your business records.
        The platform team can see account and subscription information when
        verifying a payment or helping with support. We do not sell your
        data, and we do not share it with advertisers.
      </p>

      <h2 className="mt-8 text-xl font-medium">Cookies and login</h2>
      <p className="mt-2 text-muted-foreground">
        We use a session cookie to keep you logged in. It contains no
        advertising or tracking information.
      </p>

      <h2 className="mt-8 text-xl font-medium">Your choices</h2>
      <p className="mt-2 text-muted-foreground">
        You can change your account details from the app. If you stop using
        Flexpharma, contact us to ask what happens to your stored data.
      </p>
    </div>
  );
}
