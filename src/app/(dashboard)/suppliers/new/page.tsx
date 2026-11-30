import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SupplierForm } from "@/components/purchases/supplier-form";

/** Add a supplier (Phase 4). Owner / Manager only — enforced by the action. */
export default function NewSupplierPage() {
  return (
    <div>
      <PageHeader
        title="Add supplier"
        description="Add a supplier your pharmacy buys medicine from."
        actions={
          <Button variant="secondary" asChild>
            <Link href="/suppliers">Back to suppliers</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <SupplierForm />
        </CardContent>
      </Card>
    </div>
  );
}
