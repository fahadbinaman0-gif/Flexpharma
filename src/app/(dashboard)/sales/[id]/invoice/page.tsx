import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceView } from "@/components/sales/invoice-view";
import { invoiceQrText } from "@/lib/invoice-qr";
import { getSale } from "@/lib/server/sales";
import { listBranches } from "@/lib/server/inventory";
import { requireMembership } from "@/lib/server/membership";
import { getServerDictionary } from "@/lib/i18n/server";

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
  const t = await getServerDictionary();
  // The QR is drawn on the server so it prints with the invoice —
  // no third-party QR service ever sees the sale.
  const qrDataUrl = await QRCode.toDataURL(
    invoiceQrText({
      pharmacyName: organization.name,
      invoiceNo: sale.invoice_no,
      createdAt: sale.created_at,
      total: sale.total,
      paidAmount: sale.paid_amount,
    }),
    { width: 160, margin: 1, errorCorrectionLevel: "M" },
  );

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title={`${t.sales.invoice} ${sale.invoice_no}`}
          description={t.sales.invoiceDesc}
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
        drugLicense={organization.drug_license_no}
        proprietorName={organization.proprietor_name}
        pharmacyEmail={organization.email}
        branchName={branch?.name ?? ""}
        qrDataUrl={qrDataUrl}
      />
    </div>
  );
}
