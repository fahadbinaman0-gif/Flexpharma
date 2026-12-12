"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { medicineMatchesQuery } from "@/lib/search";
import type { SaleRow } from "@/lib/supabase/database.types";

/**
 * Sales list with live search: the pharmacy's own sales are already
 * loaded with the page, so typing filters the list instantly in the
 * browser — no Enter, no page refresh. One box covers the three
 * things people remember about a sale: the invoice number, the
 * customer name, or the customer phone number (every word must
 * match somewhere — see medicineMatchesQuery in src/lib/search.ts).
 * Order stays newest first; the search only filters.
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

  return (
    <div>
      <div className="mb-4">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.sales.searchPlaceholder}
          aria-label={t.sales.searchPlaceholder}
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {query.trim() === "" ? t.sales.noSales : t.sales.noSearchResults}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.invoice}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.date}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.customer}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.payment}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.status}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    {t.sales.total}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sale) => (
                  <tr key={sale.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/sales/${sale.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {sale.invoice_no}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{formatDateBD(sale.created_at)}</td>
                    <td className="px-4 py-3">{sale.customer_name ?? "—"}</td>
                    <td className="px-4 py-3">
                      {
                        t.purchases[
                          sale.payment_method as
                            | "cash"
                            | "bkash"
                            | "nagad"
                            | "card"
                            | "other"
                        ]
                      }
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-1">
                        <Badge
                          variant={
                            sale.status === "returned" ? "destructive" : "default"
                          }
                        >
                          {sale.status === "returned"
                            ? t.sales.returned
                            : t.sales.completed}
                        </Badge>
                        {belowCost.has(sale.id) ? (
                          <Badge variant="destructive">
                            {t.sales.belowCost}
                          </Badge>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">{formatBDT(sale.total)}</td>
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
