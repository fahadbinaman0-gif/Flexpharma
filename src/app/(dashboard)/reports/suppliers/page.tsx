import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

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
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.totalOutstanding}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">{formatBDT(total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">{t.nav.suppliers}</p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {suppliers.length}
            </p>
          </CardContent>
        </Card>
      </div>
      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noSuppliers}
          </CardContent>
        </Card>
      ) : (
        <>
        <div className="flex flex-col gap-2.5 md:hidden">
          {suppliers.map((supplier) => (
            <Card key={supplier.id} className="min-w-0">
              <CardContent className="flex min-w-0 items-center gap-3 p-3.5">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-[15px] font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
                >
                  {supplier.name.trim().charAt(0).toUpperCase() || "—"}
                </span>
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/suppliers/${supplier.id}`}
                    className="block truncate text-[15px] font-semibold hover:underline"
                  >
                    {supplier.name}
                  </Link>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {supplier.phone ? formatPhoneDisplay(supplier.phone) : "—"}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[11px] text-muted-foreground">
                    {t.purchases.outstanding}
                  </span>
                  <span className="block break-words text-[15px] font-bold tabular-nums">
                    {formatBDT(balances[supplier.id] ?? 0)}
                  </span>
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="hidden md:block">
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
                    <td className="px-4 py-3">{supplier.phone ? formatPhoneDisplay(supplier.phone) : "—"}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(balances[supplier.id] ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        </>
      )}
    </div>
  );
}
