import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { DuePaymentForm } from "@/components/customers/due-payment-form";
import {
  getCustomer,
  getCustomerBalances,
  getSaleDue,
  listCustomerPayments,
  listCustomerSales,
} from "@/lib/server/customers";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";
import { deactivateCustomerFormAction } from "@/lib/server/customer-actions";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Customer detail (Phase 16): profile, total spent, outstanding due,
 * open dues with a pay form each, sale history and payment history.
 * A due is only what the sale_due RPC says — total minus returns
 * minus what has been received — never a typed-in number.
 */
export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const customer = await getCustomer(id);
  if (!customer) notFound();
  const [sales, balances, payments] = await Promise.all([
    listCustomerSales(id),
    getCustomerBalances(),
    listCustomerPayments(id),
  ]);
  const dues = new Map<string, number>();
  for (const sale of sales) {
    if (sale.status !== "completed") continue;
    const due = await getSaleDue(sale.id);
    if (due > 0) dues.set(sale.id, due);
  }
  const openSales = sales.filter((sale) => dues.has(sale.id));
  const totalSpent = sales
    .filter((sale) => sale.status === "completed")
    .reduce((sum, sale) => sum + sale.total, 0);
  const invoiceBySale = new Map(sales.map((sale) => [sale.id, sale.invoice_no]));
  const role = await getCurrentRole();
  const canManage = canPerform(role, "customers.manage");
  const canSell = canPerform(role, "pos.sell");
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={customer.name}
        description={customer.address ?? undefined}
        actions={
          <div className="flex gap-2">
            {canManage ? (
              <>
                <Button variant="secondary" asChild>
                  <Link href={`/customers/${customer.id}/edit`}>
                    {t.customers.editCustomer}
                  </Link>
                </Button>
                <form
                  action={deactivateCustomerFormAction.bind(null, customer.id)}
                >
                  <Button type="submit" variant="destructive">
                    {t.customers.deactivate}
                  </Button>
                </form>
              </>
            ) : null}
            <BackLink
              href="/customers"
              label={t.customers.backToCustomers}
              className="mb-0"
            />
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">{t.customers.phone}</p>
            <p className="mt-1 font-medium">{customer.phone ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">{t.customers.notes}</p>
            <p className="mt-1 font-medium">{customer.notes ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">{t.customers.totalSpent}</p>
            <p className="mt-1 font-medium">{formatBDT(totalSpent)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">{t.customers.due}</p>
            <p className="mt-1 font-medium">{formatBDT(balances[customer.id] ?? 0)}</p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">{t.customers.openDues}</h2>
      {openSales.length === 0 ? (
        <Card className="mb-6">
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.customers.noOpenDues}
          </CardContent>
        </Card>
      ) : (
        <div className="mb-6 space-y-4">
          {openSales.map((sale) => (
            <Card key={sale.id}>
              <CardContent className="space-y-4 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    <Link
                      href={`/sales/${sale.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {sale.invoice_no}
                    </Link>{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      · {formatDateBD(sale.created_at)} · {t.sales.total}{" "}
                      {formatBDT(sale.total)}
                    </span>
                  </p>
                  <p className="text-sm">
                    {t.customers.due} {formatBDT(dues.get(sale.id) ?? 0)}
                  </p>
                </div>
                {canSell ? (
                  <DuePaymentForm saleId={sale.id} due={dues.get(sale.id) ?? 0} />
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <h2 className="mb-3 text-base font-semibold">{t.customers.salesHistory}</h2>
      {sales.length === 0 ? (
        <Card className="mb-6">
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.customers.noSales}
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6">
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
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Total
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Paid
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
                    <td className="px-4 py-3">{sale.status}</td>
                    <td className="px-4 py-3 text-right">{formatBDT(sale.total)}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(sale.paid_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <h2 className="mb-3 text-base font-semibold">{t.customers.paymentsHistory}</h2>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.customers.noPayments}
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
                    Invoice
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b last:border-0">
                    <td className="px-4 py-3">{formatDateTimeBD(payment.created_at)}</td>
                    <td className="px-4 py-3">
                      {invoiceBySale.get(payment.reference_id) ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {payment.direction === "out" ? "− " : ""}
                      {t.purchases[payment.method as "cash" | "bkash" | "nagad" | "card" | "other"]}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(payment.amount)}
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
