import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { getServerDictionary } from "@/lib/i18n/server";
import {
  getSupplier,
  getSupplierBalances,
  listPurchasesForSupplier,
} from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { deactivateSupplierFormAction } from "@/lib/server/purchase-actions";

/** Supplier detail (Phase 4): profile, outstanding, purchase history. */
export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supplier = await getSupplier(id);
  if (!supplier) notFound();
  const purchases = await listPurchasesForSupplier(id);
  const balances = await getSupplierBalances();
  const role = await getCurrentRole();
  const canManage = canPerform(role, "suppliers.manage");
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={supplier.name}
        description={supplier.address ?? undefined}
        actions={
          <div className="flex gap-2">
            {canManage ? (
              <>
                <Button variant="secondary" asChild>
                  <Link href={`/suppliers/${supplier.id}/edit`}>Edit supplier</Link>
                </Button>
                <form
                  action={deactivateSupplierFormAction.bind(null, supplier.id)}
                >
                  <Button type="submit" variant="destructive">
                    Deactivate
                  </Button>
                </form>
              </>
            ) : null}
            <BackLink
              href="/suppliers"
              label={t.purchases.backToSuppliers}
              className="mb-0"
            />
          </div>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Contact person</p>
            <p className="mt-1 font-medium">{supplier.contact_person ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Phone</p>
            <p className="mt-1 font-medium">{supplier.phone ?? "—"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Outstanding</p>
            <p className="mt-1 font-medium">
              {formatBDT(balances[supplier.id] ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">Purchases</h2>
      {purchases.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No purchases from this supplier yet.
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
