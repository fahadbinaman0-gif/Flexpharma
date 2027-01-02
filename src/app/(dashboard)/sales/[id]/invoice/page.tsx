import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { InvoiceView } from "@/components/sales/invoice-view";
import { resolveInvoiceSettings } from "@/lib/invoice-settings";
import { getSale } from "@/lib/server/sales";
import { getSaleDue } from "@/lib/server/customers";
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
  const [sale, branches, { organization }, dueAmount] = await Promise.all([
    getSale(id),
    listBranches(),
    requireMembership(),
    getSaleDue(id),
  ]);
  if (!sale) notFound();
  const branch = branches.find((b) => b.id === sale.branch_id);
  const t = await getServerDictionary();
  // The QR points at the public invoice PDF (/i/[id]) and is drawn
  // on the server so it prints with the invoice — no third-party QR
  // service ever sees the sale.
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "https://flexpharma.bond";
  const publicUrl = `${appUrl}/i/${sale.id}`;
  const qrDataUrl = await QRCode.toDataURL(publicUrl, {
    width: 160,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title={`${t.sales.invoice} ${sale.invoice_no}`}
          description={t.sales.invoiceDesc}
          actions={
            <BackLink href="/pos" label={t.sales.backToPos} className="mb-0" />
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
        publicUrl={publicUrl}
        dueAmount={dueAmount}
        settings={resolveInvoiceSettings(organization.invoice_settings)}
      />
    </div>
  );
}
