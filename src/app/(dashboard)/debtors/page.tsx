import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { listDebtors } from "@/lib/server/debtors";
import {
  buildDebtorWhatsAppUrl,
  filterDebtors,
  type Debtor,
} from "@/lib/debtors";
import { formatBDT } from "@/lib/money";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import type { Dictionary, Locale } from "@/lib/i18n/dictionary";

/**
 * Debtors (baki list) — every customer who still owes money,
 * biggest due first, with the total outstanding on top.
 *
 * The balance is the customer_balances RPC's number (sum of
 * sale_due over completed sales), never typed in. Deactivated
 * customers with a balance stay on the list, marked — the money
 * is still owed. The oldest-baki age is derived from the oldest
 * sale that still has a due (same formula as sale_due); when it
 * cannot be derived the line is omitted, never guessed.
 *
 * Access follows the Customers module: the dashboard layout
 * refuses direct visits when the Owner switched it off for the
 * role, and listDebtors re-checks customers.manage server-side.
 * The WhatsApp button only appears for a valid Bangladeshi
 * mobile and opens a prefilled reminder — nothing auto-sends.
 */
export default async function DebtorsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  await connection();
  const params = (await searchParams) ?? {};
  const q = (params.q ?? "").trim();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const d = t.debtors;
  const { debtors, totalPaisa, pharmacyName } = await listDebtors();
  const visible = filterDebtors(debtors, q);

  return (
    <div>
      <PageHeader
        title={d.title}
        description={d.description}
        actions={
          <BackLink
            href="/customers"
            label={t.customers.backToCustomers}
            className="mb-0"
          />
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:gap-4">
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">
              {d.totalOutstanding}
            </p>
            <p className="mt-1 break-words text-lg font-bold tabular-nums sm:text-xl">
              {formatBDT(totalPaisa / 100, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">
              {d.customersWithBaki}
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">
              {debtors.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {debtors.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {d.noDebtors}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <form method="get" className="flex min-w-0 gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="q"
                type="search"
                defaultValue={q}
                placeholder={d.searchPlaceholder}
                className="h-11 rounded-xl pl-9"
                aria-label={t.common.search}
              />
            </div>
            <Button
              type="submit"
              variant="secondary"
              className="h-11 shrink-0 rounded-xl"
            >
              {t.common.search}
            </Button>
          </form>

          {visible.length === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
                {d.noSearchResults}
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y">
                {visible.map((debtor) => (
                  <DebtorRow
                    key={debtor.id}
                    debtor={debtor}
                    labels={d}
                    dueLabel={t.customers.due}
                    locale={locale}
                    pharmacyName={pharmacyName}
                  />
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function oldestBakiLabel(
  debtor: Debtor,
  labels: Dictionary["debtors"],
): string | null {
  if (debtor.oldestAgeDays === null) return null;
  if (debtor.oldestAgeDays === 0) return labels.oldestBakiToday;
  if (debtor.oldestAgeDays === 1) return labels.oldestBakiOne;
  return labels.oldestBaki.replace("{days}", String(debtor.oldestAgeDays));
}

function DebtorRow({
  debtor,
  labels,
  dueLabel,
  locale,
  pharmacyName,
}: {
  debtor: Debtor;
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

  return (
    <li className="px-3.5 py-3 sm:px-4">
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300"
        >
          {debtor.name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={`/customers/${debtor.id}`}
              className="min-w-0 truncate font-semibold text-brand-700 hover:underline dark:text-brand-300"
            >
              {debtor.name}
            </Link>
            {!debtor.isActive ? (
              <Badge variant="muted">{labels.deactivated}</Badge>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {debtor.phone ?? "—"}
            {oldest ? ` · ${oldest}` : ""}
          </p>
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]"
            >
              <WhatsappIcon className="size-4" /> {labels.whatsappReminder}
            </a>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums text-destructive">
            {amountText}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{dueLabel}</p>
        </div>
        <Link
          href={`/customers/${debtor.id}`}
          aria-label={debtor.name}
          className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-ring dark:hover:bg-brand-950"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}
