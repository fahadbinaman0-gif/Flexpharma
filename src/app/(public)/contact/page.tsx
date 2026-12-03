import Link from "next/link";
import { Mail, Phone } from "lucide-react";

/**
 * Contact page (public). The email and phone below are the project
 * owner's own contact details — the user approved publishing them
 * here on 2026-11-29 ("he dew"). The email was changed to
 * Flexpharmabd@gmail.com at the user's instruction on 2026-12-02.
 * The phone was changed to 01862685903 at the user's instruction
 * on 2026-12-02. Do not replace them with invented details; if they
 * change, the user says so.
 */
export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Contact us</h1>
      <p className="mt-3 text-muted-foreground">
        Questions about Flexpharma — plans, the trial, payments, or
        anything that is not working? Write or call the team directly.
      </p>

      <div className="mt-8 space-y-4">
        <a
          href="mailto:Flexpharmabd@gmail.com"
          className="flex items-center gap-3 rounded-lg border p-5 hover:border-brand-700"
        >
          <Mail className="size-5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>
            <span className="block font-medium">Email</span>
            <span className="block text-muted-foreground">
              Flexpharmabd@gmail.com
            </span>
          </span>
        </a>
        <a
          href="tel:+8801862685903"
          className="flex items-center gap-3 rounded-lg border p-5 hover:border-brand-700"
        >
          <Phone className="size-5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>
            <span className="block font-medium">Phone</span>
            <span className="block text-muted-foreground">01862685903</span>
          </span>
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
