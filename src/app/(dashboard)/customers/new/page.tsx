import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { CustomerForm } from "@/components/customers/customer-form";
import { getServerDictionary } from "@/lib/i18n/server";

/** Add a customer (Phase 16). Owner / Manager only — enforced by the action. */
export default async function NewCustomerPage() {
  const t = await getServerDictionary();
  return (
    <div>
      <PageHeader
        title={t.customers.addCustomer}
        description={t.customers.addCustomerDesc}
        actions={
          <BackLink
            href="/customers"
            label={t.customers.backToCustomers}
            className="mb-0"
          />
        }
      />
      <Card>
        <CardContent className="pt-6">
          <CustomerForm />
        </CardContent>
      </Card>
    </div>
  );
}
