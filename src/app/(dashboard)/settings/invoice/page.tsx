import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceSettingsForm } from "@/components/settings/invoice-settings-form";
import { resolveInvoiceSettings } from "@/lib/invoice-settings";
import { getServerDictionary } from "@/lib/i18n/server";
import { requireMembership } from "@/lib/server/membership";

/**
 * Settings sub-page — invoice (Owner only; the settings layout
 * enforces settings.manage before this renders). One switch per
 * invoice line, plus a live preview of the invoice header.
 */
export default async function SettingsInvoicePage() {
  const t = await getServerDictionary();
  const { organization } = await requireMembership();

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader
        title={t.invoiceSettings.title}
        description={t.invoiceSettings.description}
      />
      <InvoiceSettingsForm
        initial={resolveInvoiceSettings(organization.invoice_settings)}
        pharmacy={{
          name: organization.name,
          phone: organization.phone,
          address: organization.address,
          drug_license_no: organization.drug_license_no,
          proprietor_name: organization.proprietor_name,
          email: organization.email,
        }}
      />
    </div>
  );
}
