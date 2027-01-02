"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  Eye,
  MapPin,
  Phone,
  QrCode,
  Receipt,
  ScrollText,
  Store,
  UserRound,
  Mail,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  SettingsSaveBar,
  SettingsSectionCard,
} from "@/components/settings/settings-section";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  invoiceContactLine,
  type InvoiceSettings,
  type InvoiceSettingKey,
} from "@/lib/invoice-settings";
import { updateInvoiceSettingsAction } from "@/lib/server/settings-actions";
import { invoiceMedicineName } from "@/lib/medicine-labels";
import { formatBDT } from "@/lib/money";

/**
 * Invoice settings form (Settings → Invoice, Owner only) — one
 * checkbox per invoice line, plus a live preview of the invoice
 * header that updates as the boxes change. The pharmacy name is
 * always shown and has no switch. An unchecked box sends nothing,
 * and the action treats a missing key as OFF, so the saved state is
 * always complete. Stays on the page after saving.
 */
export function InvoiceSettingsForm({
  initial,
  pharmacy,
}: {
  initial: InvoiceSettings;
  pharmacy: {
    name: string;
    phone: string;
    address: string | null;
    drug_license_no: string | null;
    proprietor_name: string | null;
    email: string | null;
  };
}) {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<InvoiceSettings>(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateInvoiceSettingsAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        toast.success(t.common.saved);
      }
    });
  };

  const rows: {
    key: InvoiceSettingKey;
    label: string;
    icon: LucideIcon;
  }[] = [
    {
      key: "show_address",
      icon: MapPin,
      label: t.invoiceSettings.showAddress.label,
    },
    {
      key: "show_branch",
      icon: Store,
      label: t.invoiceSettings.showBranch.label,
    },
    {
      key: "show_phone",
      icon: Phone,
      label: t.invoiceSettings.showPhone.label,
    },
    {
      key: "show_drug_license",
      icon: ScrollText,
      label: t.invoiceSettings.showDrugLicense.label,
    },
    {
      key: "show_proprietor",
      icon: UserRound,
      label: t.invoiceSettings.showProprietor.label,
    },
    {
      key: "show_email",
      icon: Mail,
      label: t.invoiceSettings.showEmail.label,
    },
    {
      key: "show_qr",
      icon: QrCode,
      label: t.invoiceSettings.showQr.label,
    },
  ];

  /** One header line: the value when set, a muted note when blank. */
  const line = (value: string | null, label: string) =>
    value ? (
      <p className="break-words text-muted-foreground">
        {label ? `${label}: ` : ""}
        {value}
      </p>
    ) : (
      <p className="break-words text-muted-foreground">
        {label ? `${label}: ` : ""}
        {t.invoiceSettings.notSet}
      </p>
    );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SettingsSectionCard
          icon={Receipt}
          title={t.pages.settings.showOnInvoice}
        >
          <div className="divide-y">
            {rows.map(({ key, label, icon: Icon }) => (
              <label
                key={key}
                htmlFor={`invoice.${key}`}
                className="flex cursor-pointer items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                  <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-medium">
                  {label}
                </span>
                <input
                  type="checkbox"
                  id={`invoice.${key}`}
                  name={key}
                  checked={settings[key]}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      [key]: event.target.checked,
                    }))
                  }
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="relative h-6 w-11 shrink-0 rounded-full bg-muted transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600 peer-focus-visible:ring-offset-2"
                />
              </label>
            ))}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {t.invoiceSettings.alwaysShown}
          </p>
        </SettingsSectionCard>

        <SettingsSectionCard icon={Eye} title={t.invoiceSettings.previewTitle}>
          <div className="rounded-2xl border border-dashed bg-muted/40 px-4 py-4 text-center text-sm leading-snug">
            <p className="break-words text-base font-bold uppercase tracking-wide">
              {t.sales.invoice}
            </p>
            <p className="mt-1 break-words text-base font-bold">{pharmacy.name}</p>
            {settings.show_address ? line(pharmacy.address, "") : null}
            {invoiceContactLine({
              settings,
              branchName: t.invoiceSettings.previewBranchSample,
              pharmacyName: pharmacy.name,
              phone: pharmacy.phone,
              mobileLabel: t.sales.mobile,
            }) ? (
              <p className="break-words text-muted-foreground">
                {invoiceContactLine({
                  settings,
                  branchName: t.invoiceSettings.previewBranchSample,
                  pharmacyName: pharmacy.name,
                  phone: pharmacy.phone,
                  mobileLabel: t.sales.mobile,
                })}
              </p>
            ) : settings.show_phone ? (
              line(pharmacy.phone, t.sales.mobile)
            ) : null}
            {settings.show_drug_license
              ? line(pharmacy.drug_license_no, t.sales.drugLicense)
              : null}
            {settings.show_proprietor
              ? line(pharmacy.proprietor_name, t.sales.proprietor)
              : null}
            {settings.show_email ? line(pharmacy.email, "") : null}
            <div className="mt-2.5 space-y-0.5 border-t border-dashed pt-2 text-left">
              <p className="break-words text-left font-medium">
                INV-20261231-00064
              </p>
              {/* Header row mirrors the invoice: serial, Item (count)
                  (owner, 2027-01-01), Qty. Sample has 2 items. */}
              <p className="flex gap-2 text-muted-foreground">
                <span className="w-5 shrink-0 text-[12px]">{t.sales.serial}</span>
                <span className="min-w-0 flex-1 text-[13px]">
                  {t.sales.item} (2)
                </span>
                <span className="shrink-0">{t.sales.qty}</span>
              </p>
              <p className="flex gap-2">
                <span className="w-5 shrink-0 text-[12px] text-muted-foreground">
                  1
                </span>
                <span className="min-w-0 flex-1 break-words text-[13px] font-medium leading-tight">
                  {invoiceMedicineName("Napa", "500 mg", "Tablet")}
                  <span className="block text-[11px] font-normal text-muted-foreground">
                    Beximco · {formatBDT(2)} {t.pos.each}
                  </span>
                </span>
                <span className="shrink-0 text-muted-foreground">10</span>
              </p>
              <p className="flex gap-2">
                <span className="w-5 shrink-0 text-[12px] text-muted-foreground">
                  2
                </span>
                <span className="min-w-0 flex-1 break-words text-[13px] font-medium leading-tight">
                  {invoiceMedicineName("Amotid", "125 mg/5 ml", "Syrup")}
                  <span className="block text-[11px] font-normal text-muted-foreground">
                    Square · {formatBDT(120)} {t.pos.each}
                  </span>
                </span>
                <span className="shrink-0 text-muted-foreground">1</span>
              </p>
            </div>
            {/* Sample totals, incl. the Due row due customers see
                (owner, 2026-12-31); fully paid invoices omit it. */}
            <div className="mt-2.5 space-y-0.5 border-t border-dashed pt-2 text-left">
              <p className="flex justify-between gap-2 font-bold">
                <span>{t.sales.total}</span>
                <span>{formatBDT(1300)}</span>
              </p>
              <p className="flex justify-between gap-2 text-muted-foreground">
                <span>{t.sales.paid}</span>
                <span>{formatBDT(500)}</span>
              </p>
              <p className="flex justify-between gap-2 font-bold text-red-600">
                <span>{t.sales.due}</span>
                <span>{formatBDT(800)}</span>
              </p>
            </div>
            {settings.show_qr ? (
              <span className="mt-3 inline-flex size-24 flex-col items-center justify-center gap-1 rounded-xl border bg-background text-muted-foreground">
                <QrCode className="size-8" aria-hidden="true" />
                <span className="text-xs">
                  {t.invoiceSettings.showQr.label}
                </span>
              </span>
            ) : null}
          </div>
        </SettingsSectionCard>
      </div>
      <SettingsSaveBar
        pending={isPending}
        saveLabel={t.common.save}
        savingLabel={t.common.saving}
        error={error}
        savedLabel={saved ? t.common.saved : null}
      />
    </form>
  );
}
