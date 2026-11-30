import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PurchasePaymentForm } from "@/components/purchases/purchase-payment-form";
import {
  getPurchase,
  listPurchaseItems,
  listPurchasePayments,
} from "@/lib/server/purchases";
import { listMedicines } from "@/lib/server/inventory";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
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
  const [items, payments, medicines] = await Promise.all([
    listPurchaseItems(id),
    listPurchasePayments(id),
    listMedicines(),
  ]);
  const medicineNames = new Map(
    medicines.map((m) => [m.id, m.brand_name]),
  );
  const role = await getCurrentRole();
  const canManage = canPerform(role, "purchases.manage");
  const due = purchase.total - purchase.paid_amount;

  return (
    <div>
      <PageHeader
        title={`Purchase ${purchase.invoice_no}`}
        description={`${purchase.suppliers.name} · ${formatDateBD(purchase.created_at)}`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/purchases">Back to purchases</Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="mt-1 font-medium capitalize">{purchase.status}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="mt-1 font-medium">{formatBDT(purchase.total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Paid</p>
            <p className="mt-1 font-medium">{formatBDT(purchase.paid_amount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Due</p>
            <p className="mt-1 font-medium">{formatBDT(due)}</p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">Items</h2>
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
                <th scope="col" className="px-4 py-3 font-medium">
                  Expiry
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Qty
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Purchase price
                </th>
                <th scope="col" className="px-4 py-3 font-medium text-right">
                  Line total
                </th>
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
                    {formatBDT(item.purchase_price)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatBDT(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {canManage && purchase.status === "draft" ? (
        <div className="mt-6 rounded-md border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Confirming adds every item to stock through the ledger. A
            confirmed purchase can only be reversed as a whole.
          </p>
          <form
            className="mt-3"
            action={confirmPurchaseFormAction.bind(null, purchase.id)}
          >
            <Button type="submit">Confirm purchase</Button>
          </form>
        </div>
      ) : null}

      {purchase.status === "confirmed" ? (
        <>
          <h2 className="mb-3 mt-8 text-base font-semibold">Payments</h2>
          {payments.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
                No payments recorded yet.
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
                        Method
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Note
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="border-b last:border-0">
                        <td className="px-4 py-3">
                          {formatDateBD(payment.created_at)}
                        </td>
                        <td className="px-4 py-3 capitalize">{payment.method}</td>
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
              <CardContent className="pt-6">
                <PurchasePaymentForm purchaseId={purchase.id} />
              </CardContent>
            </Card>
          ) : null}
          {canManage ? (
            <div className="mt-6 rounded-md border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
              <p>
                Reversing removes the stock this purchase added. It is
                refused when a payment was recorded or the stock has been
                sold.
              </p>
              <form
                className="mt-3"
                action={reversePurchaseFormAction.bind(null, purchase.id)}
              >
                <Button type="submit" variant="destructive">
                  Reverse purchase
                </Button>
              </form>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
