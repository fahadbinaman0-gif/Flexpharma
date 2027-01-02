import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Phone,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { buildDebtorWhatsAppUrl, type Debtor } from "@/lib/debtors";
import { formatBDT } from "@/lib/money";
import type { Dictionary, Locale } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Dues (baki list) premium view (owner, 2026-12-30): navy-teal
 * total hero, premium search, one card per customer with gradient
 * avatar, oldest-due chip and share-of-total bar. Light + dark:
 * every light surface carries dark: stops (the 2026-12-30 dark
 * bug was white arbitrary gradients ignoring dark variants).
 * Text, links and WhatsApp behaviour are unchanged.
 */

const AVATAR_TONES = [
  "from-[#0d9488] to-[#0f766e] shadow-teal-700/25",
  "from-[#7c6bd9] to-[#5b4bc4] shadow-violet-700/25",
  "from-[#e8a13a] to-[#d97706] shadow-amber-700/25",
  "from-[#2f8fd0] to-[#1d6fb8] shadow-sky-700/25",
  "from-[#e05a7a] to-[#c93a5e] shadow-rose-700/25",
  "from-[#1a9e7a] to-[#0e7a5f] shadow-emerald-700/25",
];

const CARD =
  "relative overflow-hidden rounded-[1.25rem] border border-slate-200/70 bg-gradient-to-br from-white via-white to-[#f4f8fb] shadow-[0_10px_28px_-14px_rgb(10_43_67/0.28),0_2px_6px_-2px_rgb(10_43_67/0.10),inset_0_1px_0_#ffffff] dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/60 dark:shadow-[0_10px_28px_-14px_rgb(0_0_0/0.70)]";

function oldestBakiLabel(
  debtor: Debtor,
  labels: Dictionary["debtors"],
): string | null {
  if (debtor.oldestAgeDays === null) return null;
  if (debtor.oldestAgeDays === 0) return labels.oldestBakiToday;
  if (debtor.oldestAgeDays === 1) return labels.oldestBakiOne;
  return labels.oldestBaki.replace("{days}", String(debtor.oldestAgeDays));
}

function ageChipClass(days: number | null): string {
  if (days === null || days <= 7)
    return "bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20";
  if (days <= 30)
    return "bg-amber-50 text-amber-700 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20";
  return "bg-rose-50 text-rose-700 ring-rose-200/80 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20";
}

export function DebtorsView({
  debtors,
  visible,
  totalPaisa,
  pharmacyName,
  q,
  labels,
  dueLabel,
  searchLabel,
  locale,
}: {
  debtors: Debtor[];
  visible: Debtor[];
  totalPaisa: number;
  pharmacyName: string;
  q: string;
  labels: Dictionary["debtors"];
  dueLabel: string;
  searchLabel: string;
  locale: Locale;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {/* Total hero */}
      <section className="relative overflow-hidden rounded-[1.4rem] bg-[linear-gradient(120deg,#06283d_0%,#0b5578_48%,#0d7a6e_105%)] p-4 text-white shadow-[0_22px_44px_-18px_rgb(6_40_61/0.70),inset_0_1px_0_rgb(255_255_255/0.18)] sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-14 size-36 rounded-full bg-teal-300/25 blur-2xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-32 opacity-60 [background-image:radial-gradient(circle,rgb(255_255_255/0.22)_1px,transparent_1.4px)] [background-size:11px_11px] [mask-image:linear-gradient(to_left,black,transparent)]"
        />
        <div className="relative flex min-w-0 items-start gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-1 ring-white/25 backdrop-blur">
            <Wallet className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-white/75">
              {labels.totalOutstanding}
            </p>
            <p className="mt-0.5 break-words text-[1.65rem] font-bold leading-tight tabular-nums tracking-tight">
              {formatBDT(totalPaisa / 100, locale)}
            </p>
            <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0b5578] shadow-sm">
              <Users className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate tabular-nums">
                {debtors.length} · {labels.customersWithBaki}
              </span>
            </p>
          </div>
        </div>
      </section>

      {debtors.length === 0 ? (
        <section className={cn(CARD, "p-5 text-center")}>
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1a9e7a] to-[#0e7a5f] text-white shadow-lg shadow-emerald-700/25">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {labels.noDebtors}
          </p>
        </section>
      ) : (
        <>
          <form method="get" className="flex min-w-0 gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="q"
                type="search"
                defaultValue={q}
                placeholder={labels.searchPlaceholder}
                className="h-12 min-w-0 rounded-2xl border-slate-200/80 bg-white pl-10 shadow-[0_8px_22px_-14px_rgb(10_43_67/0.35)] focus-visible:ring-brand-500 dark:border-white/10 dark:bg-slate-900"
                aria-label={searchLabel}
              />
            </div>
            <Button
              type="submit"
              className="h-12 shrink-0 rounded-2xl bg-[#0b2f47] px-4 font-semibold text-white shadow-lg shadow-brand-900/20 hover:bg-[#0e3d5c] dark:bg-brand-600 dark:hover:bg-brand-500"
            >
              {searchLabel}
            </Button>
          </form>

          {visible.length === 0 ? (
            <section className={cn(CARD, "p-5 text-center")}>
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2f8fd0] to-[#1d6fb8] text-white shadow-lg shadow-sky-700/25">
                <Search className="size-6" aria-hidden="true" />
              </span>
              <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {labels.noSearchResults}
              </p>
            </section>
          ) : (
            <ul className="flex min-w-0 flex-col gap-3">
              {visible.map((debtor, index) => (
                <DebtorCard
                  key={debtor.id}
                  debtor={debtor}
                  index={index}
                  totalPaisa={totalPaisa}
                  labels={labels}
                  dueLabel={dueLabel}
                  locale={locale}
                  pharmacyName={pharmacyName}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function DebtorCard({
  debtor,
  index,
  totalPaisa,
  labels,
  dueLabel,
  locale,
  pharmacyName,
}: {
  debtor: Debtor;
  index: number;
  totalPaisa: number;
  labels: Dictionary["debtors"];
  dueLabel: string;
  locale: Locale;
  pharmacyName: string;
}) {
  const amountText = formatBDT(debtor.amountPaisa / 100, locale);
  const whatsappUrl = buildDebtorWhatsAppUrl({
    template: labels.whatsappMessage,
    customerName: debtor.name,
    pharmacyName,
    amountText,
    customerPhone: debtor.phone,
  });
  const oldest = oldestBakiLabel(debtor, labels);
  const share =
    totalPaisa > 0
      ? Math.max(3, Math.min(100, (debtor.amountPaisa / totalPaisa) * 100))
      : 0;

  return (
    <li className={cn(CARD, "p-3.5 sm:p-4")}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-14 size-28 rounded-full bg-rose-100/60 blur-2xl dark:bg-rose-500/10"
      />
      <div className="relative flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br text-base font-bold text-white shadow-lg ring-1 ring-white/40",
            AVATAR_TONES[index % AVATAR_TONES.length],
          )}
        >
          {debtor.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={`/customers/${debtor.id}`}
              className="min-w-0 truncate font-semibold tracking-tight text-slate-900 hover:underline dark:text-white"
            >
              {debtor.name}
            </Link>
            {!debtor.isActive ? (
              <Badge variant="muted">{labels.deactivated}</Badge>
            ) : null}
          </div>
          <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
            <Phone className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate tabular-nums">{debtor.phone ? formatPhoneDisplay(debtor.phone) : "—"}</span>
          </p>
          {oldest ? (
            <p
              className={cn(
                "mt-2 inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
                ageChipClass(debtor.oldestAgeDays),
              )}
            >
              <CalendarClock className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{oldest}</span>
            </p>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="break-words text-base font-bold tabular-nums tracking-tight text-rose-600 dark:text-rose-400">
            {amountText}
          </p>
          <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {dueLabel}
          </p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#e05a7a] to-[#c93a5e]"
          style={{ width: `${share}%` }}
        />
      </div>

      <div className="relative mt-3 flex min-w-0 items-center gap-2">
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1eb85a] px-3 py-2 text-xs font-semibold text-white shadow-md shadow-emerald-700/25 transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]"
          >
            <WhatsappIcon className="size-4 shrink-0" />
            <span className="truncate">{labels.whatsappReminder}</span>
          </a>
        ) : null}
        <Link
          href={`/customers/${debtor.id}`}
          aria-label={debtor.name}
          className="ml-auto flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200/70 transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-ring dark:bg-white/10 dark:text-slate-300 dark:ring-white/10 dark:hover:bg-brand-950"
        >
          <ChevronRight className="size-4.5" aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}
