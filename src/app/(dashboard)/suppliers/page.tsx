import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";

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

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="The suppliers your pharmacy buys from. Outstanding balances are calculated from purchases and payments."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/suppliers/new">
                <Plus className="size-4" aria-hidden="true" /> Add supplier
              </Link>
            </Button>
          ) : undefined
        }
      />

      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No suppliers yet. Add your first supplier to start buying stock.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Supplier
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Contact person
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Phone
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Outstanding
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
