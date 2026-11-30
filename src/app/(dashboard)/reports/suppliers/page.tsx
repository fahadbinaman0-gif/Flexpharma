import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { formatBDT } from "@/lib/money";

/**
 * Supplier outstanding report (Phase 6). What is owed to each
 * supplier: confirmed purchases minus payments. The per-supplier
 * purchase history lives on the supplier's detail page.
 */
export default async function SuppliersReportPage() {
  const [suppliers, balances] = await Promise.all([
    listSuppliers(),
    getSupplierBalances(),
  ]);
  const total = suppliers.reduce((sum, s) => sum + (balances[s.id] ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Supplier outstanding"
        description="What is owed to each supplier across confirmed purchases."
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total outstanding</p>
            <p className="mt-1 text-2xl font-semibold">{formatBDT(total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Suppliers</p>
            <p className="mt-1 text-2xl font-semibold">
              {suppliers.length}
            </p>
          </CardContent>
        </Card>
      </div>
      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No suppliers yet. Add a supplier to start buying stock.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 text-right font-medium">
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
                        className="underline"
                      >
                        {supplier.name}
                      </Link>
                    </td>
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
