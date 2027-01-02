import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleAlert, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { SaleReturnForm } from "@/components/returns/sale-return-form";
import { DuePaymentForm } from "@/components/customers/due-payment-form";
import { getSale, getSaleBelowCostItems, listPaymentsForSale } from "@/lib/server/sales";
import { getSaleDue } from "@/lib/server/customers";
import { listSaleReturns } from "@/lib/server/returns";
import { medicineDisplayName } from "@/lib/search";
import { reverseSaleFormAction } from "@/lib/server/sale-actions";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Sale detail (Phase 5, returns added in Phase 14). Items with the
 * batch each line was taken from, the payment, per-item returns and
 * the whole-sale reversal. A sale is never edited — items are
 * returned one by one, or the whole sale is reversed (only while no
 * item return exists yet).
 */
export default async function SaleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sale = await getSale(id);
  if (!sale) notFound();
  const t = await getServerDictionary();
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  // Cost visibility (Feature 8): the below-cost flag is computed
  // from batch purchase prices, so it is fetched only for the
  // Owner — for everyone else the alert, the per-item badge and
  // the "Cost ৳X per unit" line below simply never exist.
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  const [payments, returns, due, belowCostItems] = await Promise.all([
    listPaymentsForSale(id),
    listSaleReturns(id),
    getSaleDue(id),
    // Read-time flag: each recorded item against its batch's
    // purchase price — no new column, no migration.
    canViewCost ? getSaleBelowCostItems(sale) : Promise.resolve([]),
  ]);
  const canSell = membership
    ? await canPerformForOrg(membership.organization_id, role, "pos.sell")
    : false;
  const totalRefunded = returns.reduce(
    (sum, r) => sum + Number(r.refund_amount),
    0,
  );
  const hasReturnable = sale.sale_items.some(
    (item) => item.quantity - (item.quantity_returned ?? 0) > 0,
  );
  const belowCostByItem = new Map(
    belowCostItems.map((item) => [item.itemId, item]),
  );
  const belowCostLoss =
    Math.round(belowCostItems.reduce((sum, item) => sum + item.loss, 0) * 100) /
    100;

  return (
    <div>
      <PageHeader
        title={`${t.sales.saleTitle} ${sale.invoice_no}`}
        description={formatDateTimeBD(sale.created_at)}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={sale.status === "returned" ? "destructive" : "default"}
            >
              {sale.status === "returned" ? t.sales.returned : t.sales.completed}
            </Badge>
            <BackLink href="/sales" label={t.sales.backToSales} className="mb-0" />
            <Button asChild>
              <Link href={`/sales/${sale.id}/invoice`}>
                <Printer className="size-4" aria-hidden="true" /> {t.sales.invoice}
              </Link>
            </Button>
          </div>
        }
      />

      {belowCostItems.length > 0 ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border-2 border-red-400 bg-red-50 p-3 text-sm leading-relaxed text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
        >
          <p className="flex items-start gap-2 font-semibold">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t.sales.belowCost}
          </p>
          <p className="mt-1">{t.sales.belowCostNote}</p>
          <p className="mt-1 font-semibold">
            {t.pos.belowCostTotalLoss.replace(
              "{amount}",
              formatBDT(belowCostLoss),
            )}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.sales.customer}</p>
            <p className="mt-1 break-words font-medium">
              {sale.customer_id ? (
                <Link
                  href={`/customers/${sale.customer_id}`}
                  className="font-medium text-brand-700 hover:underline"
                >
                  {sale.customer_name ?? t.sales.walkIn}
                </Link>
              ) : (
                (sale.customer_name ?? t.sales.walkIn)
              )}
            </p>
            {sale.customer_phone ? (
              <p className="break-words text-sm text-muted-foreground">{formatPhoneDisplay(sale.customer_phone)}</p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.sales.payment}</p>
            <p className="mt-1 font-medium">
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
            </p>
            <p className="text-sm text-muted-foreground">
              {t.sales.paid} {formatBDT(sale.paid_amount)}
            </p>
            {sale.status === "completed" && due > 0 ? (
              <p className="text-sm font-semibold tabular-nums text-destructive">
                {t.customers.due} {formatBDT(due)}
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-3.5 sm:p-5">
            <p className="text-xs text-muted-foreground">{t.sales.total}</p>
            <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{formatBDT(sale.total)}</p>
            <p className="text-sm text-muted-foreground">
              {t.pos.subtotal} {formatBDT(sale.subtotal)} · {t.pos.discountLine}{" "}
              {formatBDT(sale.discount)}
            </p>
            {totalRefunded > 0 ? (
              <p className="text-sm text-muted-foreground">
                {t.returns.refund} {formatBDT(totalRefunded)} ·{" "}
                {t.returns.title}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-2.5 mt-6 text-base font-semibold">{t.sales.items}</h2>
      <Card className="overflow-hidden">
        {/* Phone: compact rows instead of a wide table. */}
        <ul className="divide-y md:hidden">
          {sale.sale_items.map((item) => (
            <li key={item.id} className="flex items-start gap-2 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-snug">
                  {medicineDisplayName(
                    item.medicines.brand_name,
                    item.medicines.strength,
                  )}
                </p>
                {item.medicines.generic_name ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.medicines.generic_name}
                  </p>
                ) : null}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.inventory.batchNo} {item.batch_no} · {t.sales.qty}{" "}
                  {item.quantity}
                  {(item.quantity_returned ?? 0) > 0
                    ? ` · ${t.returns.returned} ${item.quantity_returned}`
                    : ""}{" "}
                  · {formatBDT(item.unit_price)}
                </p>
                {belowCostByItem.get(item.id) ? (
                  <span className="mt-1.5 flex flex-wrap items-center gap-1">
                    <Badge variant="destructive">{t.sales.belowCost}</Badge>
                    <span className="text-xs font-medium text-red-700 dark:text-red-400">
                      {t.sales.belowCostDetail.replace(
                        "{cost}",
                        formatBDT(
                          belowCostByItem.get(item.id)?.purchasePrice ?? 0,
                        ),
                      )}
                    </span>
                  </span>
                ) : null}
              </div>
              <p className="shrink-0 font-semibold tabular-nums">
                {formatBDT(item.line_total)}
              </p>
            </li>
          ))}
        </ul>
        {/* Desktop: the full table. */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 font-medium">
                  {t.inventory.medicine}
                </th>
                <th scope="col" className="px-4 py-2.5 font-medium">
                  {t.inventory.batchNo}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  {t.sales.qty}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  {t.returns.returned}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  {t.sales.unitPrice}
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  {t.sales.lineTotal}
                </th>
              </tr>
            </thead>
            <tbody>
              {sale.sale_items.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-4 py-2.5">
                    <span className="font-medium">
                      {medicineDisplayName(
                        item.medicines.brand_name,
                        item.medicines.strength,
                      )}
                    </span>
                    {item.medicines.generic_name ? (
                      <span className="block text-xs text-muted-foreground">
                        {item.medicines.generic_name}
                      </span>
                    ) : null}
                    {belowCostByItem.get(item.id) ? (
                      <span className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge variant="destructive">
                          {t.sales.belowCost}
                        </Badge>
                        <span className="text-xs font-medium text-red-700 dark:text-red-400">
                          {t.sales.belowCostDetail.replace(
                            "{cost}",
                            formatBDT(
                              belowCostByItem.get(item.id)?.purchasePrice ?? 0,
                            ),
                          )}
                        </span>
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5">{item.batch_no}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{item.quantity}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {item.quantity_returned ?? 0}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatBDT(item.unit_price)}</td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatBDT(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {sale.status === "completed" && canSell ? (
        <>
          <h2 className="mb-2.5 mt-6 text-base font-semibold">
            {t.returns.returnItems}
          </h2>
          <Card>
            <CardContent className="p-3.5 sm:p-5">
              {hasReturnable ? (
                <SaleReturnForm saleId={sale.id} items={sale.sale_items} />
              ) : (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t.returns.noReturnableItems}
                </p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {returns.length > 0 ? (
        <>
          <h2 className="mb-2.5 mt-6 text-base font-semibold">
            {t.returns.returnHistory}
          </h2>
          <Card className="overflow-hidden">
            <ul className="divide-y md:hidden">
              {returns.map((ret) => (
                <li key={ret.id} className="flex items-start gap-2 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">
                      {ret.sale_return_items
                        .map(
                          (ri) =>
                            `${medicineDisplayName(ri.medicines.brand_name, ri.medicines.strength)} × ${ri.quantity}`,
                        )
                        .join(", ")}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDateBD(ret.created_at)} ·{" "}
                      {ret.condition === "good"
                        ? t.returns.conditions.good
                        : t.returns.conditions.damaged}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">
                    {formatBDT(ret.refund_amount)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      {t.returns.returnedOn}
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      {t.returns.condition}
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      {t.returns.item}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      {t.returns.refund}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {returns.map((ret) => (
                    <tr key={ret.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {formatDateBD(ret.created_at)}
                      </td>
                      <td className="px-4 py-2.5">
                        {ret.condition === "good"
                          ? t.returns.conditions.good
                          : t.returns.conditions.damaged}
                      </td>
                      <td className="px-4 py-2.5">
                        {ret.sale_return_items
                          .map(
                            (ri) =>
                              `${medicineDisplayName(ri.medicines.brand_name, ri.medicines.strength)} × ${ri.quantity}`,
                          )
                          .join(", ")}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                        {formatBDT(ret.refund_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      <h2 className="mb-2.5 mt-6 text-base font-semibold">{t.sales.payments}</h2>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {t.sales.noPayments}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y md:hidden">
            {payments.map((payment) => (
              <li key={payment.id} className="flex items-start gap-2 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium capitalize">
                    {payment.direction === "in" ? t.sales.directionIn : t.sales.directionOut} ·{" "}
                    {
                      t.purchases[
                        payment.method as
                          | "cash"
                          | "bkash"
                          | "nagad"
                          | "card"
                          | "other"
                      ]
                    }
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateBD(payment.created_at)}
                    {payment.note ? ` · ${payment.note}` : ""}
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
                    {t.sales.direction}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.method}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.sales.note}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.sales.amount}
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-4 py-2.5">{formatDateBD(payment.created_at)}</td>
                    <td className="px-4 py-2.5">{payment.direction === "in" ? t.sales.directionIn : t.sales.directionOut}</td>
                    <td className="px-4 py-2.5">
                      {
                        t.purchases[
                          payment.method as
                            | "cash"
                            | "bkash"
                            | "nagad"
                            | "card"
                            | "other"
                        ]
                      }
                    </td>
                    <td className="px-4 py-2.5">{payment.note ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatBDT(payment.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {sale.status === "completed" && sale.customer_id && due > 0 && canSell ? (
        <>
          <h2 className="mb-2.5 mt-6 text-base font-semibold">
            {t.customers.recordDuePayment}
          </h2>
          <Card>
            <CardContent className="p-3.5 sm:p-5">
              <DuePaymentForm saleId={sale.id} due={due} />
            </CardContent>
          </Card>
        </>
      ) : null}

      {sale.status === "completed" && returns.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-brand-100 bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
          <p>{t.sales.reverseNote}</p>
          <form
            className="mt-3"
            action={reverseSaleFormAction.bind(null, sale.id)}
          >
            <Button type="submit" variant="destructive">
              {t.sales.reverseSale}
            </Button>
          </form>
        </div>
      ) : null}

      {/* Sticky total + invoice bar: reachable anywhere on a long sale. */}
      <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mt-6 flex items-center justify-between gap-3 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur print:hidden">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t.sales.total}</p>
          <p className="truncate text-lg font-bold tabular-nums">
            {formatBDT(sale.total)}
          </p>
        </div>
        {sale.status === "completed" && due > 0 ? (
          <div className="min-w-0 text-right">
            <p className="text-xs text-muted-foreground">{t.customers.due}</p>
            <p className="truncate font-semibold tabular-nums text-destructive">
              {formatBDT(due)}
            </p>
          </div>
        ) : null}
        <Button asChild className="shrink-0">
          <Link href={`/sales/${sale.id}/invoice`}>
            <Printer className="size-4" aria-hidden="true" /> {t.sales.invoice}
          </Link>
        </Button>
      </div>
    </div>
  );
}
