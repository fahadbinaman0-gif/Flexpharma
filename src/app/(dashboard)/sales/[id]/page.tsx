import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getSale, listPaymentsForSale } from "@/lib/server/sales";
import { reverseSaleFormAction } from "@/lib/server/sale-actions";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";

/**
 * Sale detail (Phase 5). Items with the batch each line was taken
 * from, the payment, and the whole-sale reversal. A sale is never
 * edited — only reversed, which restores the stock and records a
 * reversal payment.
 */
export default async function SaleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sale = await getSale(id);
  if (!sale) notFound();
  const payments = await listPaymentsForSale(id);

  return (
    <div>
      <PageHeader
        title={`Sale ${sale.invoice_no}`}
        description={`${formatDateTimeBD(sale.created_at)} · ${sale.status === "returned" ? "Returned" : "Completed"}`}
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link href="/sales">Back to sales</Link>
            </Button>
            <Button asChild>
              <Link href={`/sales/${sale.id}/invoice`}>
                <Printer className="size-4" aria-hidden="true" /> Invoice
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Customer</p>
            <p className="mt-1 font-medium">{sale.customer_name ?? "Walk-in"}</p>
            {sale.customer_phone ? (
              <p className="text-sm text-muted-foreground">{sale.customer_phone}</p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Payment</p>
            <p className="mt-1 font-medium capitalize">{sale.payment_method}</p>
            <p className="text-sm text-muted-foreground">
              Paid {formatBDT(sale.paid_amount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="mt-1 text-2xl font-bold">{formatBDT(sale.total)}</p>
            <p className="text-sm text-muted-foreground">
              Subtotal {formatBDT(sale.subtotal)} · Discount {formatBDT(sale.discount)}
            </p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-base font-semibold">Items</h2>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th scope="col" className="px-4 py-3 font-medium">
                  Medicine
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Batch
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Qty
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Unit price
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Line total
                </th>
              </tr>
            </thead>
            <tbody>
              {sale.sale_items.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-medium">
                      {item.medicines.brand_name}
                      {item.medicines.strength ? ` ${item.medicines.strength}` : ""}
                    </span>
                    {item.medicines.generic_name ? (
                      <span className="block text-xs text-muted-foreground">
                        {item.medicines.generic_name}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{item.batch_no}</td>
                  <td className="px-4 py-3 text-right">{item.quantity}</td>
                  <td className="px-4 py-3 text-right">{formatBDT(item.unit_price)}</td>
                  <td className="px-4 py-3 text-right">{formatBDT(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <h2 className="mb-3 mt-8 text-base font-semibold">Payments</h2>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No payments recorded for this sale.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Direction
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Note
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b last:border-0">
                    <td className="px-4 py-3">{formatDateBD(payment.created_at)}</td>
                    <td className="px-4 py-3 capitalize">{payment.direction}</td>
                    <td className="px-4 py-3 capitalize">{payment.method}</td>
                    <td className="px-4 py-3">{payment.note ?? "—"}</td>
                    <td className="px-4 py-3 text-right">{formatBDT(payment.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {sale.status === "completed" ? (
        <div className="mt-6 rounded-md border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Reversing returns the whole sale: the stock goes back and a
            reversal payment is recorded. A reversed sale cannot be reversed
            again.
          </p>
          <form
            className="mt-3"
            action={reverseSaleFormAction.bind(null, sale.id)}
          >
            <Button type="submit" variant="destructive">
              Reverse sale
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
