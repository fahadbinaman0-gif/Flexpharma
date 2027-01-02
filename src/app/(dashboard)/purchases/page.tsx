import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ScanInvoiceButton } from "@/components/purchases/scan-invoice-button";
import { listPurchases } from "@/lib/server/purchases";
import { listPurchaseReturnTotals } from "@/lib/server/returns";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { compareInvoiceTotal, toPaisa } from "@/lib/purchase-invoice-check";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Purchases list (Phase 4). Draft purchases change no stock —
 * stock only moves when a purchase is confirmed on its detail page.
 * Staff can view; only Owner / Manager can create.
 *
 * Phone: compact tappable rows (invoice + supplier/date left,
 * total/due right). Desktop keeps the table.
 */
export default async function PurchasesPage() {
  const [purchases, returnTotals] = await Promise.all([
    listPurchases(),
    listPurchaseReturnTotals(),
  ]);
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "purchases.manage")
    : false;
  const t = await getServerDictionary();

  const rows = purchases.map((purchase) => ({
    purchase,
    // Due is total − returned − paid (Phase 14): the list
    // used to ignore returns and overstate what is owed.
    due:
      Number(purchase.total) -
      (returnTotals.get(purchase.id) ?? 0) -
      Number(purchase.paid_amount),
    // Receive check: flag a purchase whose stored invoice
    // total differs from its lines by more than ৳1.00.
    invoiceMismatch: compareInvoiceTotal(
      toPaisa(Number(purchase.total)),
      purchase.invoice_total === null
        ? null
        : Number(purchase.invoice_total),
    ).mismatch,
    statusLabel:
      purchase.status === "draft"
        ? t.purchases.draft
        : purchase.status === "confirmed"
          ? t.purchases.confirmed
          : t.purchases.reversed,
    statusVariant: (purchase.status === "draft"
      ? "secondary"
      : purchase.status === "confirmed"
        ? "default"
        : "destructive") as "secondary" | "default" | "destructive",
  }));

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
              <ScanInvoiceButton />
              <Button asChild>
                <Link href="/purchases/new">
                  <Plus className="size-4" aria-hidden="true" /> {t.purchases.addPurchase}
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noPurchases}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone rows */}
          <div className="divide-y md:hidden">
            {rows.map(({ purchase, due, invoiceMismatch, statusLabel, statusVariant }) => (
              <Link
                key={purchase.id}
                href={`/purchases/${purchase.id}`}
                className="flex min-w-0 items-center gap-3 px-3.5 py-3 transition hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-semibold">
                      {purchase.invoice_no}
                    </span>
                    <Badge variant={statusVariant} className="shrink-0">
                      {statusLabel}
                    </Badge>
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {purchase.suppliers.name} · {formatDateBD(purchase.created_at)}
                  </p>
                  {invoiceMismatch ? (
                    <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                      {t.purchases.invoiceDiffers}
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">
                    {formatBDT(purchase.total)}
                  </p>
                  <p
                    className={`mt-0.5 text-xs tabular-nums ${
                      due > 0
                        ? "font-medium text-red-700 dark:text-red-400"
                        : "text-muted-foreground"
                    }`}
                  >
                    {t.purchases.due} {formatBDT(due)}
                  </p>
                </div>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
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
                {rows.map(({ purchase, due, invoiceMismatch, statusLabel, statusVariant }) => (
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
                      <Badge variant={statusVariant}>{statusLabel}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(purchase.total)}
                      {invoiceMismatch ? (
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          {t.purchases.invoiceDiffers}
                        </p>
                      ) : null}
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums ${due > 0 ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground"}`}
                    >
                      {formatBDT(due)}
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
