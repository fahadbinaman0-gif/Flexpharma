import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listSales } from "@/lib/server/sales";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Sales list (Phase 5). Every completed or returned sale, newest
 * first. A sale is never edited or deleted — only reversed as a whole
 * from its detail page.
 */
export default async function SalesPage() {
  const sales = await listSales();
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.sales.title}
        description={t.pages.sales.description}
        actions={
          <Button asChild>
            <Link href="/pos">
              <Plus className="size-4" aria-hidden="true" /> {t.sales.newSale}
            </Link>
          </Button>
        }
      />

      {sales.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.sales.noSales}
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
                {sales.map((sale) => (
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
                      <Badge
                        variant={
                          sale.status === "returned" ? "destructive" : "default"
                        }
                      >
                        {sale.status === "returned"
                          ? t.sales.returned
                          : t.sales.completed}
                      </Badge>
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
