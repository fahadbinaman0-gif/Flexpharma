import Link from "next/link";
import { HandCoins, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listCustomers, getCustomerBalances } from "@/lib/server/customers";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";
import { Badge } from "@/components/ui/badge";
import { customerTypeOf } from "@/lib/customers";

/**
 * Customers list (Phase 16) — the pharmacy's own customers.
 * Due is calculated from completed sales minus what was received,
 * never typed in. Staff can view; only Owner / Manager can add.
 */
export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  const typeFilter = type === "credit" || type === "regular" ? type : null;
  const allCustomers = await listCustomers();
  const customers = typeFilter
    ? allCustomers.filter((c) => customerTypeOf(c) === typeFilter)
    : allCustomers;
  const balances = await getCustomerBalances();
  const role = await getCurrentRole();
  const canManage = canPerform(role, "customers.manage");
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.customers.title}
        description={t.pages.customers.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" asChild>
              <Link href="/debtors">
                <HandCoins className="size-4" aria-hidden="true" /> {t.nav.debtors}
              </Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href="/customers/new">
                  <Plus className="size-4" aria-hidden="true" /> {t.customers.addCustomer}
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            { value: null, label: t.customers.filterAll },
            { value: "regular", label: t.customers.typeRegular },
            { value: "credit", label: t.customers.typeCredit },
          ] as const
        ).map((option) => (
          <Button
            key={option.label}
            variant={typeFilter === option.value ? "default" : "secondary"}
            size="sm"
            asChild
          >
            <Link
              href={
                option.value ? `/customers?type=${option.value}` : "/customers"
              }
            >
              {option.label}
            </Link>
          </Button>
        ))}
      </div>

      {customers.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.customers.noCustomers}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.customers.customerName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.customers.customerType}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.customers.phone}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.customers.address}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    {t.customers.due}
                  </th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/customers/${customer.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {customer.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          customerTypeOf(customer) === "credit"
                            ? "default"
                            : "muted"
                        }
                      >
                        {customerTypeOf(customer) === "credit"
                          ? t.customers.typeCredit
                          : t.customers.typeRegular}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{customer.phone ?? "—"}</td>
                    <td className="px-4 py-3">{customer.address ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(balances[customer.id] ?? 0)}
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
