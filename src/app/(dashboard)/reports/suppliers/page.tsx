import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";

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
  const t = await getServerDictionary();

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.suppliers.title}
        description={t.reports.suppliersDesc}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.totalOutstanding}
            </p>
            <p className="mt-1 text-2xl font-semibold">{formatBDT(total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">{t.nav.suppliers}</p>
            <p className="mt-1 text-2xl font-semibold">
              {suppliers.length}
            </p>
          </CardContent>
        </Card>
      </div>
      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noSuppliers}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">
                    {t.purchases.supplierName}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.purchases.phone}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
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
