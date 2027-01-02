import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Suppliers list (Phase 4) — the suppliers the pharmacy buys from.
 * Outstanding is calculated from confirmed purchases minus payments,
 * never typed in. Staff can view; only Owner / Manager can add.
 *
 * Phone: compact tappable rows (name + contact/phone left,
 * outstanding right). Desktop keeps the table.
 */
export default async function SuppliersPage() {
  const suppliers = await listSuppliers();
  const balances = await getSupplierBalances();
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "suppliers.manage")
    : false;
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
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noSuppliers}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone rows */}
          <div className="divide-y md:hidden">
            {suppliers.map((supplier) => {
              const outstanding = balances[supplier.id] ?? 0;
              const sub = [supplier.contact_person, formatPhoneDisplay(supplier.phone)]
                .filter(Boolean)
                .join(" · ");
              return (
                <Link
                  key={supplier.id}
                  href={`/suppliers/${supplier.id}`}
                  className="flex min-w-0 items-center gap-3 px-3.5 py-3 transition hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {supplier.name}
                    </p>
                    {sub ? (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {sub}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        outstanding > 0
                          ? "text-red-700 dark:text-red-400"
                          : ""
                      }`}
                    >
                      {formatBDT(outstanding)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t.purchases.outstanding}
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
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
                    <td className="px-4 py-3">{supplier.phone ? formatPhoneDisplay(supplier.phone) : "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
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
