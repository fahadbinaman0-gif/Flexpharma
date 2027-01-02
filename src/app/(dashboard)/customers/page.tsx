import Link from "next/link";
import { ChevronRight, HandCoins, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listCustomers, getCustomerBalances } from "@/lib/server/customers";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";
import { Badge } from "@/components/ui/badge";
import { customerTypeOf } from "@/lib/customers";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Customers list (Phase 16) — the pharmacy's own customers.
 * Due is calculated from completed sales minus what was received,
 * never typed in. Staff can view; only Owner / Manager can add.
 *
 * Phone shows compact tappable rows (name, phone/address below, due
 * on the right); the wide table is desktop-only.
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
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "customers.manage")
    : false;
  const t = await getServerDictionary();

  const typeBadge = (customer: (typeof customers)[number]) => (
    <Badge
      variant={customerTypeOf(customer) === "credit" ? "default" : "muted"}
    >
      {customerTypeOf(customer) === "credit"
        ? t.customers.typeCredit
        : t.customers.typeRegular}
    </Badge>
  );

  const filterOptions = [
    { value: null, label: t.customers.filterAll, count: allCustomers.length },
    {
      value: "regular",
      label: t.customers.typeRegular,
      count: allCustomers.filter((c) => customerTypeOf(c) === "regular")
        .length,
    },
    {
      value: "credit",
      label: t.customers.typeCredit,
      count: allCustomers.filter((c) => customerTypeOf(c) === "credit")
        .length,
    },
  ] as const;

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

      <div className="mb-3 flex flex-wrap gap-1.5" role="group">
        {filterOptions.map((option) => {
          const active = typeFilter === option.value;
          return (
            <Button
              key={option.label}
              variant={active ? "default" : "secondary"}
              size="sm"
              className="min-h-9 rounded-full px-3.5"
              asChild
            >
              <Link
                href={
                  option.value ? `/customers?type=${option.value}` : "/customers"
                }
                aria-current={active ? "true" : undefined}
              >
                {option.label}
                <span
                  className={
                    active
                      ? "rounded-full bg-white/20 px-1.5 text-xs tabular-nums"
                      : "rounded-full bg-brand-100 px-1.5 text-xs tabular-nums text-brand-800 dark:bg-brand-900 dark:text-brand-200"
                  }
                >
                  {option.count}
                </span>
              </Link>
            </Button>
          );
        })}
      </div>

      {customers.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground sm:p-5">
            {t.customers.noCustomers}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone: compact rows, whole row tappable. */}
          <ul className="divide-y md:hidden">
            {customers.map((customer) => {
              const due = balances[customer.id] ?? 0;
              return (
                <li key={customer.id}>
                  <Link
                    href={`/customers/${customer.id}`}
                    className="flex items-center gap-2.5 px-3.5 py-3 transition-colors hover:bg-brand-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-brand-50 dark:hover:bg-brand-950/40"
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                    >
                      {customer.name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="min-w-0 truncate font-semibold">
                          {customer.name}
                        </span>
                        {typeBadge(customer)}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {customer.phone ? formatPhoneDisplay(customer.phone) : "—"}
                        {customer.address ? ` · ${customer.address}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span
                        className={
                          due > 0
                            ? "block font-semibold tabular-nums text-destructive"
                            : "block font-semibold tabular-nums"
                        }
                      >
                        {formatBDT(due)}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {t.customers.due}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Desktop: the full table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.customers.customerName}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.customers.customerType}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.customers.phone}
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    {t.customers.address}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    {t.customers.due}
                  </th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => {
                  const due = balances[customer.id] ?? 0;
                  return (
                    <tr
                      key={customer.id}
                      className="border-b transition-colors last:border-0 hover:bg-brand-50/60 dark:hover:bg-brand-950/40"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/customers/${customer.id}`}
                          className="font-medium text-brand-700 hover:underline dark:text-brand-300"
                        >
                          {customer.name}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">{typeBadge(customer)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        {customer.phone ? formatPhoneDisplay(customer.phone) : "—"}
                      </td>
                      <td className="px-4 py-2.5">{customer.address ?? "—"}</td>
                      <td
                        className={
                          due > 0
                            ? "px-4 py-2.5 text-right font-medium tabular-nums text-destructive"
                            : "px-4 py-2.5 text-right tabular-nums"
                        }
                      >
                        {formatBDT(due)}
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
