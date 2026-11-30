import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listPurchases } from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

/**
 * Purchases list (Phase 4). Draft purchases change no stock —
 * stock only moves when a purchase is confirmed on its detail page.
 * Staff can view; only Owner / Manager can create.
 */
export default async function PurchasesPage() {
  const purchases = await listPurchases();
  const role = await getCurrentRole();
  const canManage = canPerform(role, "purchases.manage");

  return (
    <div>
      <PageHeader
        title="Purchases"
        description="Buy stock from suppliers. Confirmed purchases increase stock through stock movements, in one transaction."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/purchases/new">
                <Plus className="size-4" aria-hidden="true" /> New purchase
              </Link>
            </Button>
          ) : undefined
        }
      />

      {purchases.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No purchases yet. Create your first purchase to fill the shelves.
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
                    Supplier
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
                    Due
                  </th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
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
                    <td className="px-4 py-3 capitalize">{purchase.status}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(purchase.total)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(purchase.total - purchase.paid_amount)}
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
