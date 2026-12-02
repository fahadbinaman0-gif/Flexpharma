import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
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
          <Button variant="secondary" asChild>
            <Link href="/customers">{t.customers.backToCustomers}</Link>
          </Button>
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
