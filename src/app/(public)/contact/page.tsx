import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";

/**
 * Contact page (public). The email and phone are the project
 * owner's own contact details — the user approved publishing them
 * here on 2026-11-29 ("he dew"). The email was changed to
 * Flexpharmabd@gmail.com at the user's instruction on 2026-12-02.
 * The phone was changed to 01862685903 at the user's instruction
 * on 2026-12-02. The WhatsApp link was added at the user's
 * instruction on 2026-12-05 — same number, which he confirmed is
 * his WhatsApp number. Since 2026-12-06 (user: "number gulo hide
 * kore sudhu icon diye dew") the page shows icon-only buttons —
 * the address and the number live only in the links, never as
 * visible text. Do not replace them with invented details; if they
 * change, the user says so.
 */
export const metadata: Metadata = pageMetadata({
  title: "Contact Flexpharma",
  description:
    "Contact Flexpharma — email, phone or WhatsApp — about pharmacy management software for pharmacies in Bangladesh.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Contact us</h1>
      <p className="mt-3 text-muted-foreground">
        Questions about Flexpharma — plans, the trial, payments, or
        anything that is not working? Write or call the team directly.
      </p>

      {/* Icon-only contact buttons (user, 2026-12-06): tapping an
          icon opens mail, calls, or opens the WhatsApp chat. The
          labels survive as aria-labels (and hover titles), and the
          square style matches the footer. */}
      <div className="mt-8 flex items-center gap-3">
        <a
          href="mailto:Flexpharmabd@gmail.com"
          aria-label="Email"
          title="Email"
          className="flex size-10 items-center justify-center rounded-md border border-brand-200 bg-white/70 text-brand-900/80 transition hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-brand-100/80 dark:hover:bg-white/10"
        >
          <Mail className="size-5" aria-hidden="true" />
        </a>
        <a
          href="tel:+8801862685903"
          aria-label="Phone"
          title="Phone"
          className="flex size-10 items-center justify-center rounded-md border border-brand-200 bg-white/70 text-brand-900/80 transition hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-brand-100/80 dark:hover:bg-white/10"
        >
          <Phone className="size-5" aria-hidden="true" />
        </a>
        <a
          href="https://wa.me/8801862685903"
          aria-label="WhatsApp"
          title="WhatsApp"
          target="_blank"
          rel="noreferrer"
          className="flex size-10 items-center justify-center rounded-md bg-[#25D366] text-white shadow-sm transition hover:brightness-110"
        >
          <WhatsappIcon className="size-6" />
        </a>
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        Before writing, the{" "}
        <Link href="/faq" className="font-medium text-brand-700">
          FAQ
        </Link>{" "}
        already answers the common questions about the trial, payment and
        your data.
      </p>
    </div>
  );
}
