import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listSales } from "@/lib/server/sales";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

/**
 * Sales list (Phase 5). Every completed or returned sale, newest
 * first. A sale is never edited or deleted — only reversed as a whole
 * from its detail page.
 */
export default async function SalesPage() {
  const sales = await listSales();

  return (
    <div>
      <PageHeader
        title="Sales"
        description="Every sale at the counter, with invoice number, payment method and total."
        actions={
          <Button asChild>
            <Link href="/pos">
              <Plus className="size-4" aria-hidden="true" /> New sale
            </Link>
          </Button>
        }
      />

      {sales.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No sales yet. Open the POS to make the first sale.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Invoice
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Customer
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Payment
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Total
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
                    <td className="px-4 py-3 capitalize">{sale.payment_method}</td>
                    <td className="px-4 py-3 capitalize">{sale.status}</td>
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
