import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { deactivateSupplierFormAction } from "@/lib/server/purchase-actions";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Supplier detail (Phase 4): profile, outstanding, purchase history.
 * Phone: stat cards two-up and compact purchase rows; desktop
 * keeps the table. Labels reuse the purchases dictionary keys
 * (this page previously hard-coded English).
 */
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
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "suppliers.manage")
    : false;
  const t = await getServerDictionary();
  const outstanding = balances[supplier.id] ?? 0;

  const statusOf = (status: string) => ({
    label:
      status === "draft"
        ? t.purchases.draft
        : status === "confirmed"
          ? t.purchases.confirmed
          : t.purchases.reversed,
    variant: (status === "draft"
      ? "secondary"
      : status === "confirmed"
        ? "default"
        : "destructive") as "secondary" | "default" | "destructive",
  });

  return (
    <div>
      <PageHeader
        title={supplier.name}
        description={supplier.address ?? undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage ? (
              <>
                <Button variant="secondary" asChild>
                  <Link href={`/suppliers/${supplier.id}/edit`}>
                    {t.purchases.editSupplier}
                  </Link>
                </Button>
                <form
                  action={deactivateSupplierFormAction.bind(null, supplier.id)}
                >
                  <Button type="submit" variant="destructive">
                    {t.purchases.deactivate}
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

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.purchases.contactPerson}
            </p>
            <p className="mt-1 truncate text-sm font-semibold">
              {supplier.contact_person ?? "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.purchases.phone}</p>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums">
              {supplier.phone ? formatPhoneDisplay(supplier.phone) : "—"}
            </p>
          </CardContent>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.purchases.outstanding}
            </p>
            <p
              className={`mt-1 text-lg font-semibold tabular-nums ${
                outstanding > 0 ? "text-red-700 dark:text-red-400" : ""
              }`}
            >
              {formatBDT(outstanding)}
            </p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">{t.nav.purchases}</h2>
      {purchases.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.noSupplierPurchases}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone rows */}
          <div className="divide-y md:hidden">
            {purchases.map((purchase) => {
              const due = purchase.total - purchase.paid_amount;
              const status = statusOf(purchase.status);
              return (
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
                      <Badge variant={status.variant} className="shrink-0">
                        {status.label}
                      </Badge>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDateBD(purchase.created_at)}
                    </p>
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
              );
            })}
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
                  const status = statusOf(purchase.status);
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
                      <td className="px-4 py-3">
                        {formatDateBD(purchase.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatBDT(purchase.total)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatBDT(purchase.total - purchase.paid_amount)}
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
