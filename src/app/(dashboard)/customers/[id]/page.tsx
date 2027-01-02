import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";
import { deactivateCustomerFormAction } from "@/lib/server/customer-actions";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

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
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "customers.manage")
    : false;
  const canSell = membership
    ? await canPerformForOrg(membership.organization_id, role, "pos.sell")
    : false;
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={customer.name}
        description={customer.address ?? undefined}
        actions={
          <div className="flex flex-wrap gap-2">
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

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.customers.phone}</p>
            <p className="mt-1 break-words font-medium">{customer.phone ? formatPhoneDisplay(customer.phone) : "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.customers.notes}</p>
            <p className="mt-1 break-words font-medium">{customer.notes ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.customers.totalSpent}</p>
            <p className="mt-1 font-semibold tabular-nums">{formatBDT(totalSpent)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.customers.due}</p>
            <p
              className={
                (balances[customer.id] ?? 0) > 0
                  ? "mt-1 font-semibold tabular-nums text-destructive"
                  : "mt-1 font-semibold tabular-nums"
              }
            >
              {formatBDT(balances[customer.id] ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-2.5 text-base font-semibold">{t.customers.openDues}</h2>
      {openSales.length === 0 ? (
        <Card className="mb-5">
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {t.customers.noOpenDues}
          </CardContent>
        </Card>
      ) : (
        <div className="mb-5 space-y-2.5">
          {openSales.map((sale) => (
            <Card key={sale.id}>
              <CardContent className="space-y-3 p-3.5 sm:p-5">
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
                  <p className="shrink-0 text-right">
                    <span className="block font-semibold tabular-nums text-destructive">
                      {formatBDT(dues.get(sale.id) ?? 0)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t.customers.due}
                    </span>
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

      <h2 className="mb-2.5 text-base font-semibold">{t.customers.salesHistory}</h2>
      {sales.length === 0 ? (
        <Card className="mb-5">
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {t.customers.noSales}
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-5 overflow-hidden">
          {/* Phone: compact rows, whole row tappable. */}
          <ul className="divide-y md:hidden">
            {sales.map((sale) => (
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
                      <Badge
                        variant={
                          sale.status === "returned" ? "destructive" : "default"
                        }
                      >
                        {sale.status === "returned"
                          ? t.sales.returned
                          : t.sales.completed}
                      </Badge>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {formatDateBD(sale.created_at)} · {t.sales.paid}{" "}
                      {formatBDT(sale.paid_amount)}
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
                    {t.sales.status}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.sales.total}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.sales.paid}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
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
                    <td className="whitespace-nowrap px-4 py-2.5">{formatDateBD(sale.created_at)}</td>
                    <td className="px-4 py-2.5">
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
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatBDT(sale.total)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatBDT(sale.paid_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <h2 className="mb-2.5 text-base font-semibold">{t.customers.paymentsHistory}</h2>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {t.customers.noPayments}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y md:hidden">
            {payments.map((payment) => (
              <li key={payment.id} className="flex items-start gap-2 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {invoiceBySale.get(payment.reference_id) ?? "—"}
                    {" · "}
                    {payment.direction === "out" ? "− " : ""}
                    {t.purchases[payment.method as "cash" | "bkash" | "nagad" | "card" | "other"]}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateTimeBD(payment.created_at)}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">
                  {formatBDT(payment.amount)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.date}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.invoice}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.method}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.sales.amount}
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5">{formatDateTimeBD(payment.created_at)}</td>
                    <td className="px-4 py-2.5">
                      {invoiceBySale.get(payment.reference_id) ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {payment.direction === "out" ? "− " : ""}
                      {t.purchases[payment.method as "cash" | "bkash" | "nagad" | "card" | "other"]}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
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
