import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Suppliers list (Phase 4) — the suppliers the pharmacy buys from.
 * Outstanding is calculated from confirmed purchases minus payments,
 * never typed in. Staff can view; only Owner / Manager can add.
 */
export default async function SuppliersPage() {
  const suppliers = await listSuppliers();
  const balances = await getSupplierBalances();
  const role = await getCurrentRole();
  const canManage = canPerform(role, "suppliers.manage");
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.suppliers.title}
        description={t.pages.suppliers.description}
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/suppliers/new">
                <Plus className="size-4" aria-hidden="true" /> {t.purchases.addSupplier}
              </Link>
            </Button>
          ) : undefined
        }
      />

      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noSuppliers}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.supplierName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.contactPerson}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.purchases.phone}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    {t.purchases.outstanding}
                  </th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/suppliers/${supplier.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {supplier.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{supplier.contact_person ?? "—"}</td>
                    <td className="px-4 py-3">{supplier.phone ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(balances[supplier.id] ?? 0)}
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
