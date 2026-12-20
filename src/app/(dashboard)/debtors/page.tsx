import Link from "next/link";
import { connection } from "next/server";
import { Search } from "lucide-react";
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

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {d.totalOutstanding}
            </p>
            <p className="mt-1 text-xl font-semibold">
              {formatBDT(totalPaisa / 100, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {d.customersWithBaki}
            </p>
            <p className="mt-1 text-xl font-semibold">{debtors.length}</p>
          </CardContent>
        </Card>
      </div>

      {debtors.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {d.noDebtors}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <form method="get" className="flex min-w-0 gap-2">
            <Input
              name="q"
              defaultValue={q}
              placeholder={d.searchPlaceholder}
              className="min-w-0 flex-1"
              aria-label={t.common.search}
            />
            <Button type="submit" variant="secondary" className="shrink-0">
              <Search className="size-4" aria-hidden="true" /> {t.common.search}
            </Button>
          </form>

          {visible.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
                {d.noSearchResults}
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {visible.map((debtor) => (
                <DebtorCard
                  key={debtor.id}
                  debtor={debtor}
                  labels={d}
                  dueLabel={t.customers.due}
                  locale={locale}
                  pharmacyName={pharmacyName}
                />
              ))}
            </div>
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

function DebtorCard({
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
    <Card>
      <CardContent className="flex flex-col gap-2 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link
              href={`/customers/${debtor.id}`}
              className="min-w-0 font-medium text-brand-700 hover:underline"
            >
              {debtor.name}
            </Link>
            {!debtor.isActive ? (
              <Badge variant="muted">{labels.deactivated}</Badge>
            ) : null}
          </div>
          <p className="text-base font-semibold">
            {dueLabel} {amountText}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          {debtor.phone ?? "—"}
          {oldest ? ` · ${oldest}` : ""}
        </p>
        {whatsappUrl ? (
          <div>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
            >
              <WhatsappIcon className="size-5" /> {labels.whatsappReminder}
            </a>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
