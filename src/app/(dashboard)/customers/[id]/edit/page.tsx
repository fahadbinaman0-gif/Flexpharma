import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerForm } from "@/components/customers/customer-form";
import { getCustomer } from "@/lib/server/customers";
import { getServerDictionary } from "@/lib/i18n/server";

/** Edit a customer (Phase 16). Owner / Manager only — enforced by the action. */
export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const customer = await getCustomer(id);
  if (!customer) notFound();
  const t = await getServerDictionary();
  return (
    <div>
      <PageHeader
        title={t.customers.editCustomer}
        description={customer.name}
        actions={
          <Button variant="secondary" asChild>
            <Link href={`/customers/${customer.id}`}>{customer.name}</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <CustomerForm
            customerId={customer.id}
            defaultValues={{
              name: customer.name,
              phone: customer.phone ?? "",
              address: customer.address ?? "",
              notes: customer.notes ?? "",
              customerType:
                customer.customer_type === "credit" ? "credit" : "regular",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
