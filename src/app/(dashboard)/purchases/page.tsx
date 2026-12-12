import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listPurchases } from "@/lib/server/purchases";
import { listPurchaseReturnTotals } from "@/lib/server/returns";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { compareInvoiceTotal, toPaisa } from "@/lib/purchase-invoice-check";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Purchases list (Phase 4). Draft purchases change no stock —
 * stock only moves when a purchase is confirmed on its detail page.
 * Staff can view; only Owner / Manager can create.
 */
export default async function PurchasesPage() {
  const [purchases, returnTotals] = await Promise.all([
    listPurchases(),
    listPurchaseReturnTotals(),
  ]);
  const role = await getCurrentRole();
  const canManage = canPerform(role, "purchases.manage");
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.purchases.title}
        description={t.pages.purchases.description}
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" asChild>
                <Link href="/purchases/restock">
                  {t.purchases.restockPlanner}
                </Link>
              </Button>
              <Button asChild>
                <Link href="/purchases/new">
                  <Plus className="size-4" aria-hidden="true" /> {t.purchases.addPurchase}
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {purchases.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noPurchases}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.invoiceNo}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.supplier}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.purchaseDate}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.status}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    {t.purchases.total}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    {t.purchases.due}
                  </th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => {
                  // Due is total − returned − paid (Phase 14): the list
                  // used to ignore returns and overstate what is owed.
                  const due =
                    Number(purchase.total) -
                    (returnTotals.get(purchase.id) ?? 0) -
                    Number(purchase.paid_amount);
                  // Receive check: flag a purchase whose stored invoice
                  // total differs from its lines by more than ৳1.00.
                  const invoiceMismatch = compareInvoiceTotal(
                    toPaisa(Number(purchase.total)),
                    purchase.invoice_total === null
                      ? null
                      : Number(purchase.invoice_total),
                  ).mismatch;
                  return (
                  <tr key={purchase.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/purchases/${purchase.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {purchase.invoice_no}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{purchase.suppliers.name}</td>
                    <td className="px-4 py-3">
                      {formatDateBD(purchase.created_at)}
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(purchase.total)}
                      {invoiceMismatch ? (
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          {t.purchases.invoiceDiffers}
                        </p>
                      ) : null}
                    </td>
                    <td
                      className={`px-4 py-3 text-right ${due > 0 ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground"}`}
                    >
                      {formatBDT(due)}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
