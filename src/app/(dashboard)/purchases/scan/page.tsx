import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { InvoiceScan } from "@/components/purchases/invoice-scan";
import { listSuppliers } from "@/lib/server/purchases";
import { listBranches, listMedicines } from "@/lib/server/inventory";
import { getServerDictionary } from "@/lib/i18n/server";

/** Scan supplier invoice -> review -> confirm adds stock. */
export default async function ScanPurchasePage() {
  const [suppliers, branches, medicines] = await Promise.all([
    listSuppliers(), listBranches(), listMedicines(),
  ]);
  const t = await getServerDictionary();
  return (
    <div>
      <PageHeader title={t.purchases.scanInvoiceTitle} description={t.purchases.scanInvoiceHint}
        actions={<BackLink href="/purchases" label={t.purchases.backToPurchases} className="mb-0" />} />
      <Card><CardContent className="p-4">
        <InvoiceScan suppliers={suppliers} branches={branches} medicines={medicines} />
      </CardContent></Card>
    </div>
  );
}
