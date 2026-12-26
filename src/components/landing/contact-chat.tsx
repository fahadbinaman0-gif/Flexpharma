"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, MessageCircle, Send, X } from "lucide-react";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { useLanguage } from "@/lib/i18n/language-context";
import { sendContactMessage } from "@/lib/server/contact-actions";
import { validateContact } from "@/lib/contact-validation";

/**
 * Floating contact panel (owner, 2026-12-23 — idea from a
 * competitor screenshot, original Flexpharma design): the message
 * is sent from the site itself via a server action and emailed to
 * the owner's inbox — the visitor never leaves for WhatsApp.
 * WhatsApp stays only as a small secondary link. Name and an
 * 11-digit phone are required (owner, 2026-12-25) so the owner
 * can reply; a hidden honeypot field catches bots.
 *
 * On phones the button sits above the landing sticky trial CTA
 * (bottom-3 bar, ~60px tall), so the two never overlap; on larger
 * screens it rests at the usual corner. The hero demo button opens
 * this panel with the demo request prefilled (custom event).
 */
export const OPEN_CONTACT_EVENT = "flexpharma:open-contact";

export function OpenContactButton({
  prefill,
  className,
  children,
}: {
  prefill: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent(OPEN_CONTACT_EVENT, { detail: prefill }),
        )
      }
    >
      {children}
    </button>
  );
}

type Status =
  | "idle"
  | "sending"
  | "sent"
  | "nameInvalid"
  | "phoneInvalid"
  | "invalid"
  | "rate"
  | "sendFailed";

export function ContactChat() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setMessage(detail);
      setStatus("idle");
      setOpen(true);
    };
    window.addEventListener(OPEN_CONTACT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CONTACT_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const send = async () => {
    if (status === "sending") return;
    const checked = validateContact({ name, phone, message });
    if (!checked.ok) {
      setStatus(checked.error);
      return;
    }
    setStatus("sending");
    const result = await sendContactMessage({ name, phone, message, company });
    if (result.ok) {
      setStatus("sent");
      setMessage("");
    } else {
      setStatus(result.error);
    }
  };

  const errorText =
    status === "nameInvalid"
      ? t.landing.chatNameError
      : status === "phoneInvalid"
        ? t.landing.chatPhoneError
        : status === "invalid"
          ? t.landing.chatInvalid
          : status === "rate"
            ? t.landing.chatRateError
            : status === "sendFailed"
              ? t.landing.chatError
              : null;

  const inputClass =
    "w-full min-w-0 rounded-xl border border-brand-100 bg-brand-50/50 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/25 dark:border-white/10 dark:bg-white/[0.05] dark:focus:bg-brand-950";

  return (
    <>
      {open ? (
        <div
          role="dialog"
          aria-label={t.landing.chatTitle}
          className="fixed right-4 bottom-40 z-50 max-h-[calc(100dvh-11rem)] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-brand-100 bg-white shadow-2xl shadow-brand-950/30 sm:right-6 sm:bottom-24 sm:max-h-[calc(100dvh-8rem)] dark:border-white/10 dark:bg-brand-950"
        >
          <div className="relative overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-950 px-5 py-4 text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 size-28 rounded-full bg-teal-400/25 blur-2xl"
            />
            <div className="relative flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-bold tracking-tight">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <MessageCircle className="size-4" aria-hidden="true" />
                  </span>
                  {t.landing.chatTitle}
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-white/70">
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-emerald-400"
                  />
                  {t.landing.chatSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.landing.chatClose}
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {status === "sent" ? (
            <div className="px-5 py-8 text-center">
              <CheckCircle2
                className="mx-auto size-11 text-brand-600 dark:text-brand-300"
                aria-hidden="true"
              />
              <p className="mt-3 font-semibold">{t.landing.chatSuccessTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.landing.chatSuccessBody}
              </p>
              <button
                type="button"
                onClick={() => setStatus("idle")}
                className="mt-5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-200"
              >
                {t.landing.chatSendAnother}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 px-5 py-4">
              <p className="text-sm text-muted-foreground">
                {t.landing.chatIntro}
              </p>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t.landing.chatName}
                autoComplete="name"
                required
                aria-invalid={status === "nameInvalid"}
                className={inputClass}
              />
              <input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder={t.landing.chatPhone}
                autoComplete="tel"
                inputMode="tel"
                required
                aria-invalid={status === "phoneInvalid"}
                className={inputClass}
              />
              <textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder={t.landing.chatMessage}
                rows={3}
                className={`${inputClass} resize-none`}
              />
              {/* Honeypot: hidden from people, bots fill it in. */}
              <input
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                name="company"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />
              {errorText ? (
                <p role="alert" className="text-[13px] font-medium text-red-600 dark:text-red-400">
                  {errorText}
                </p>
              ) : null}
              <button
                type="button"
                onClick={send}
                disabled={status === "sending"}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 text-sm font-semibold text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25 transition hover:shadow-lg disabled:opacity-60"
              >
                <Send className="size-4" aria-hidden="true" />
                {status === "sending" ? t.landing.chatSending : t.landing.chatSend}
              </button>
              <a
                href="https://wa.me/8801862685903"
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 pt-0.5 text-[13px] font-medium text-muted-foreground transition hover:text-brand-700 dark:hover:text-brand-200"
              >
                <span className="flex size-4 items-center justify-center rounded-full bg-[#25D366]">
                  <WhatsappIcon className="size-2.5" />
                </span>
                {t.landing.chatDirect}
              </a>
            </div>
          )}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? t.landing.chatClose : t.landing.chatOpen}
        className="fixed right-4 bottom-[5.75rem] z-50 flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 text-white shadow-xl shadow-brand-900/35 ring-1 ring-white/40 transition hover:-translate-y-0.5 hover:shadow-2xl sm:right-6 sm:bottom-6"
      >
        {open ? (
          <X className="size-6" aria-hidden="true" />
        ) : (
          <MessageCircle className="size-6" aria-hidden="true" />
        )}
      </button>
    </>
  );
}
