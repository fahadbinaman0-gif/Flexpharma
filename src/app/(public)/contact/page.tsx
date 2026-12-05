import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";

/**
 * Contact page (public). The email and phone below are the project
 * owner's own contact details — the user approved publishing them
 * here on 2026-11-29 ("he dew"). The email was changed to
 * Flexpharmabd@gmail.com at the user's instruction on 2026-12-02.
 * The phone was changed to 01862685903 at the user's instruction
 * on 2026-12-02. The WhatsApp card was added at the user's
 * instruction on 2026-12-05 — same number (01862685903), which he
 * confirmed is his WhatsApp number. Do not replace them with
 * invented details; if they change, the user says so.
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
          className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg dark:bg-brand-950"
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
          className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg dark:bg-brand-950"
        >
          <Phone className="size-5 shrink-0 text-brand-700" aria-hidden="true" />
          <span>
            <span className="block font-medium">Phone</span>
            <span className="block text-muted-foreground">01862685903</span>
          </span>
        </a>
        <a
          href="https://wa.me/8801862685903"
          className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-white p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg dark:bg-brand-950"
        >
          <MessageCircle
            className="size-5 shrink-0 text-brand-700"
            aria-hidden="true"
          />
          <span>
            <span className="block font-medium">WhatsApp</span>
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
