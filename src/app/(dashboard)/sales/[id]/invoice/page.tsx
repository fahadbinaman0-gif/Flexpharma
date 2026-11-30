import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceView } from "@/components/sales/invoice-view";
import { getSale } from "@/lib/server/sales";
import { listBranches } from "@/lib/server/inventory";
import { requireMembership } from "@/lib/server/membership";

/**
 * Printable invoice page (Phase 5). Thermal 80mm and A4 layouts,
 * printed from the browser. The app shell is hidden in print, so
 * only the invoice reaches the paper.
 */
export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [sale, branches, { organization }] = await Promise.all([
    getSale(id),
    listBranches(),
    requireMembership(),
  ]);
  if (!sale) notFound();
  const branch = branches.find((b) => b.id === sale.branch_id);

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title={`Invoice ${sale.invoice_no}`}
          description="Thermal 80mm or A4 — choose the format, then print."
          actions={
            <Button variant="secondary" asChild>
              <Link href={`/sales/${sale.id}`}>Back to sale</Link>
            </Button>
          }
        />
      </div>
      <InvoiceView
        sale={sale}
        pharmacyName={organization.name}
        pharmacyPhone={organization.phone}
        pharmacyAddress={organization.address}
        branchName={branch?.name ?? ""}
      />
    </div>
  );
}
