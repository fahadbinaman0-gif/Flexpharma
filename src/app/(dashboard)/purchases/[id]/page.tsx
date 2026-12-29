import { notFound } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { PurchasePaymentForm } from "@/components/purchases/purchase-payment-form";
import { PurchaseReturnForm } from "@/components/returns/purchase-return-form";
import {
  getPurchase,
  listPurchaseItems,
  listPurchasePayments,
} from "@/lib/server/purchases";
import { medicineDisplayName } from "@/lib/search";
import { listPurchaseReturns } from "@/lib/server/returns";
import { listMedicines } from "@/lib/server/inventory";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { compareInvoiceTotal, toPaisa } from "@/lib/purchase-invoice-check";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";
import {
  confirmPurchaseFormAction,
  reversePurchaseFormAction,
} from "@/lib/server/purchase-actions";

/**
 * Purchase detail (Phase 4): items, totals, status actions and payments.
 * - Draft: Confirm adds every item to stock through the ledger.
 * - Confirmed: record payments (cash / bKash / Nagad / card / other);
 *   overpayment is refused by the database. Reverse removes the
 *   stock again, and is refused once a payment exists.
 * Staff can view; Owner / Manager act — enforced by the actions.
 */
export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const purchase = await getPurchase(id);
  if (!purchase) notFound();
  const t = await getServerDictionary();
  const [items, payments, medicines, returns] = await Promise.all([
    listPurchaseItems(id),
    listPurchasePayments(id),
    listMedicines(),
    listPurchaseReturns(id),
  ]);
  const medicineNames = new Map(
    medicines.map((m) => [
      m.id,
      medicineDisplayName(m.brand_name, m.strength),
    ]),
  );
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "purchases.manage")
    : false;
  // Cost visibility (Feature 8): the per-line purchase price and
  // its line total are hidden from Manager and Staff — the line
  // total divided by the quantity would give the unit cost away.
  // The summary cards above (total / paid / due) stay: they are
  // the aggregate amounts the purchase workflow needs to record
  // payments, and no per-unit cost or margin follows from them.
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  const totalReturned = returns.reduce(
    (sum, r) => sum + Number(r.refund_amount),
    0,
  );
  const due = purchase.total - totalReturned - purchase.paid_amount;
  const hasReturnable = items.some(
    (item) => item.quantity - (item.quantity_returned ?? 0) > 0,
  );
  // Receive check, shown again here: the stored invoice total
  // against the sum of the lines (purchase.total). A difference of
  // ৳1.00 or less is rounding, not a mismatch.
  const invoiceComparison = compareInvoiceTotal(
    toPaisa(Number(purchase.total)),
    purchase.invoice_total === null
      ? null
      : Number(purchase.invoice_total),
  );
  const signedDifference =
    invoiceComparison.differencePaisa === null
      ? null
      : (invoiceComparison.differencePaisa > 0 ? "+" : "") +
        formatBDT(invoiceComparison.differencePaisa / 100);

  return (
    <div>
      <PageHeader
        title={`${t.purchases.purchaseTitle} ${purchase.invoice_no}`}
        description={`${purchase.suppliers.name} · ${formatDateBD(purchase.created_at)}`}
        actions={
          <BackLink
            href="/purchases"
            label={t.purchases.backToPurchases}
            className="mb-0"
          />
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.purchases.status}</p>
            <p className="mt-1">
              <Badge
                variant={
                  purchase.status === "draft"
                    ? "secondary"
                    : purchase.status === "confirmed"
                      ? "default"
                      : "destructive"
                }
              >
                {purchase.status === "draft"
                  ? t.purchases.draft
                  : purchase.status === "confirmed"
                    ? t.purchases.confirmed
                    : t.purchases.reversed}
              </Badge>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.purchases.total}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatBDT(purchase.total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.purchases.paid}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatBDT(purchase.paid_amount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.purchases.due}</p>
            <p className={`mt-1 text-lg font-semibold tabular-nums ${due > 0 ? "text-red-700 dark:text-red-400" : ""}`}>{formatBDT(due)}</p>
            {totalReturned > 0 ? (
              <p className="text-xs text-muted-foreground">
                {t.returns.refund} {formatBDT(totalReturned)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">
        {t.purchases.invoiceSection}
      </h2>
      <Card className="mb-5">
        <CardContent className="p-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">
                {t.purchases.invoiceNo}
              </dt>
              <dd className="mt-1 font-medium">{purchase.invoice_no}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {t.purchases.invoiceTotal}
              </dt>
              <dd className="mt-1 font-medium">
                {purchase.invoice_total !== null
                  ? formatBDT(purchase.invoice_total)
                  : "—"}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-xs text-muted-foreground">
                {t.purchases.invoiceDifference}
              </dt>
              <dd className="mt-1 font-medium">{signedDifference ?? "—"}</dd>
              <p
                className={`mt-0.5 text-xs ${
                  invoiceComparison.mismatch
                    ? "font-medium text-amber-700 dark:text-amber-300"
                    : "text-muted-foreground"
                }`}
              >
                {invoiceComparison.invoiceTotalPaisa === null
                  ? t.purchases.invoiceNotRecorded
                  : invoiceComparison.mismatch
                    ? t.purchases.invoiceDiffers
                    : t.purchases.invoiceMatches}
              </p>
            </div>
          </dl>
        </CardContent>
      </Card>

      <h2 className="mb-3 text-base font-semibold">{t.purchases.items}</h2>
      <Card className="overflow-hidden">
        {/* Phone rows (cost lines only when canViewCost, as in the table) */}
        <div className="divide-y md:hidden">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex min-w-0 items-center gap-3 px-3.5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {medicineNames.get(item.medicine_id) ?? item.medicine_id}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {t.inventory.batchNo} {item.batch_no} ·{" "}
                  {t.inventory.expiryDate} {formatDateBD(item.expiry_date)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.sales.qty} {item.quantity} · {t.returns.returned}{" "}
                  {item.quantity_returned ?? 0}
                  {canViewCost && item.purchase_price !== null
                    ? ` · ${t.inventory.purchasePrice} ${formatBDT(item.purchase_price)}`
                    : ""}
                </p>
              </div>
              {canViewCost && item.line_total !== null ? (
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatBDT(item.line_total)}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th scope="col" className="px-4 py-3 font-medium">
                  {t.inventory.medicine}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t.inventory.batchNo}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t.inventory.expiryDate}
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  {t.sales.qty}
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  {t.returns.returned}
                </th>
                {canViewCost ? (
                  <>
                    <th scope="col" className="px-4 py-3 font-medium text-right">
                      {t.inventory.purchasePrice}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium text-right">
                      {t.sales.lineTotal}
                    </th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    {medicineNames.get(item.medicine_id) ?? item.medicine_id}
                  </td>
                  <td className="px-4 py-3">{item.batch_no}</td>
                  <td className="px-4 py-3">{formatDateBD(item.expiry_date)}</td>
                  <td className="px-4 py-3 text-right">{item.quantity}</td>
                  <td className="px-4 py-3 text-right">
                    {item.quantity_returned ?? 0}
                  </td>
                  {canViewCost ? (
                    <>
                      <td className="px-4 py-3 text-right">
                        {item.purchase_price === null
                          ? "—"
                          : formatBDT(item.purchase_price)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.line_total === null
                          ? "—"
                          : formatBDT(item.line_total)}
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {purchase.status === "confirmed" && canManage ? (
        <>
          <h2 className="mb-3 mt-6 text-base font-semibold">
            {t.returns.returnItems}
          </h2>
          <Card>
            <CardContent className="p-4">
              {hasReturnable ? (
                <PurchaseReturnForm
                  purchaseId={purchase.id}
                  items={items.map((item) => ({
                    id: item.id,
                    medicine_id: item.medicine_id,
                    batch_no: item.batch_no,
                    quantity: item.quantity,
                    quantity_returned: item.quantity_returned,
                  }))}
                  medicineNames={medicineNames}
                />
              ) : (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t.returns.noReturnablePurchaseItems}
                </p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {returns.length > 0 ? (
        <>
          <h2 className="mb-3 mt-6 text-base font-semibold">
            {t.returns.returnHistory}
          </h2>
          <Card className="overflow-hidden">
            <div className="divide-y md:hidden">
              {returns.map((ret) => (
                <div
                  key={ret.id}
                  className="flex min-w-0 items-center gap-3 px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {ret.purchase_return_items
                        .map(
                          (ri) =>
                            `${medicineNames.get(ri.medicine_id) ?? ri.medicine_id} × ${ri.quantity}`,
                        )
                        .join(", ")}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t.returns.returnedOn} {formatDateBD(ret.created_at)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">
                    {formatBDT(ret.refund_amount)}
                  </p>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.returns.returnedOn}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.returns.item}
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      {t.returns.refund}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {returns.map((ret) => (
                    <tr key={ret.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        {formatDateBD(ret.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        {ret.purchase_return_items
                          .map(
                            (ri) =>
                              `${medicineNames.get(ri.medicine_id) ?? ri.medicine_id} × ${ri.quantity}`,
                          )
                          .join(", ")}
                      </td>
                      <td className="px-4 py-3 text-right">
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

      {canManage && purchase.status === "draft" ? (
        <div className="mt-6 rounded-2xl border border-brand-100 bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
          <p>{t.purchases.confirmNote}</p>
          {invoiceComparison.mismatch && signedDifference !== null ? (
            <p
              role="alert"
              className="mt-2 flex gap-2 font-medium text-amber-700 dark:text-amber-300"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              {t.purchases.confirmMismatchNote} {signedDifference}.
            </p>
          ) : null}
          <form
            className="mt-3"
            action={confirmPurchaseFormAction.bind(null, purchase.id)}
          >
            <Button type="submit" className="h-11 w-full sm:w-auto">{t.purchases.confirmPurchase}</Button>
          </form>
        </div>
      ) : null}

      {purchase.status === "confirmed" ? (
        <>
          <h2 className="mb-3 mt-6 text-base font-semibold">{t.purchases.payments}</h2>
          {payments.length === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
                {t.purchases.noPayments}
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y md:hidden">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex min-w-0 items-center gap-3 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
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
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {formatDateBD(payment.created_at)}
                        {payment.note ? ` · ${payment.note}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatBDT(payment.amount)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t.sales.date}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t.sales.method}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t.sales.note}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium text-right">
                        {t.sales.amount}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b last:border-0">
                        <td className="px-4 py-3">
                          {formatDateBD(payment.created_at)}
                        </td>
                        <td className="px-4 py-3">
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
                        <td className="px-4 py-3">{payment.note ?? "—"}</td>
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
          {canManage ? (
            <Card className="mt-4">
              <CardContent className="p-4">
                <PurchasePaymentForm purchaseId={purchase.id} />
              </CardContent>
            </Card>
          ) : null}
          {canManage && returns.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-brand-100 bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
              <p>{t.purchases.reverseNote}</p>
              <form
                className="mt-3"
                action={reversePurchaseFormAction.bind(null, purchase.id)}
              >
                <Button type="submit" variant="destructive" className="h-11 w-full sm:w-auto">
                  {t.purchases.reversePurchase}
                </Button>
              </form>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
