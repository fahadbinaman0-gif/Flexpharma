"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { medicineMatchesQuery } from "@/lib/search";
import type { SaleRow } from "@/lib/supabase/database.types";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Sales list with live search: the pharmacy's own sales are already
 * loaded with the page, so typing filters the list instantly in the
 * browser — no Enter, no page refresh. One box covers the three
 * things people remember about a sale: the invoice number, the
 * customer name, or the customer phone number (every word must
 * match somewhere — see medicineMatchesQuery in src/lib/search.ts).
 * Order stays newest first; the search only filters.
 *
 * Phone shows compact tappable rows (invoice + customer, date and
 * payment below, total and status on the right); the wide table is
 * desktop-only so nothing scrolls sideways on a phone.
 */
export function SalesLiveSearch({
  initialSales,
  initialQuery,
  belowCostSaleIds = [],
}: {
  initialSales: SaleRow[];
  initialQuery: string;
  /** Sale ids with at least one line sold below its batch cost. */
  belowCostSaleIds?: string[];
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const belowCost = useMemo(
    () => new Set(belowCostSaleIds),
    [belowCostSaleIds],
  );
  const filtered = useMemo(() => {
    const q = query.trim();
    if (q === "") return initialSales;
    return initialSales.filter((sale) =>
      medicineMatchesQuery(
        [sale.invoice_no, sale.customer_name, sale.customer_phone],
        q,
      ),
    );
  }, [initialSales, query]);

  const paymentLabel = (sale: SaleRow) =>
    t.purchases[
      sale.payment_method as "cash" | "bkash" | "nagad" | "card" | "other"
    ];

  const statusBadges = (sale: SaleRow) => (
    <>
      <Badge variant={sale.status === "returned" ? "destructive" : "default"}>
        {sale.status === "returned" ? t.sales.returned : t.sales.completed}
      </Badge>
      {belowCost.has(sale.id) ? (
        <Badge variant="destructive">{t.sales.belowCost}</Badge>
      ) : null}
    </>
  );

  return (
    <div>
      <div className="relative mb-3">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.sales.searchPlaceholder}
          aria-label={t.sales.searchPlaceholder}
          className="h-11 rounded-xl pl-9"
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {query.trim() === "" ? t.sales.noSales : t.sales.noSearchResults}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone: compact rows, whole row tappable. */}
          <ul className="divide-y md:hidden">
            {filtered.map((sale) => (
              <li key={sale.id}>
                <Link
                  href={`/sales/${sale.id}`}
                  className="flex items-center gap-2 px-3.5 py-3 transition-colors hover:bg-brand-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-brand-50 dark:hover:bg-brand-950/40"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-brand-700 dark:text-brand-300">
                        {sale.invoice_no}
                      </span>
                      {statusBadges(sale)}
                    </span>
                    <span className="mt-0.5 block truncate text-sm">
                      {sale.customer_name ?? "—"}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {formatDateBD(sale.created_at)} · {paymentLabel(sale)}
                      {sale.customer_phone ? ` · ${formatPhoneDisplay(sale.customer_phone)}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums">
                      {formatBDT(sale.total)}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {t.sales.total}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: the full table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.invoice}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.date}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.customer}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.payment}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.status}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.sales.total}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sale) => (
                  <tr
                    key={sale.id}
                    className="border-b transition-colors last:border-0 hover:bg-brand-50/60 dark:hover:bg-brand-950/40"
                  >
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/sales/${sale.id}`}
                        className="font-medium text-brand-700 hover:underline dark:text-brand-300"
                      >
                        {sale.invoice_no}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {formatDateBD(sale.created_at)}
                    </td>
                    <td className="px-4 py-2.5">{sale.customer_name ?? "—"}</td>
                    <td className="px-4 py-2.5">{paymentLabel(sale)}</td>
                    <td className="px-4 py-2.5">
                      <span className="flex flex-wrap items-center gap-1">
                        {statusBadges(sale)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                      {formatBDT(sale.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
