"use client";

import { useState, useTransition, type FormEvent } from "react";
import { CircleAlert, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  type InvoiceSettings,
  type InvoiceSettingKey,
} from "@/lib/invoice-settings";
import { updateInvoiceSettingsAction } from "@/lib/server/settings-actions";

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
    description: string;
  }[] = [
    {
      key: "show_address",
      label: t.invoiceSettings.showAddress.label,
      description: t.invoiceSettings.showAddress.description,
    },
    {
      key: "show_phone",
      label: t.invoiceSettings.showPhone.label,
      description: t.invoiceSettings.showPhone.description,
    },
    {
      key: "show_drug_license",
      label: t.invoiceSettings.showDrugLicense.label,
      description: t.invoiceSettings.showDrugLicense.description,
    },
    {
      key: "show_proprietor",
      label: t.invoiceSettings.showProprietor.label,
      description: t.invoiceSettings.showProprietor.description,
    },
    {
      key: "show_email",
      label: t.invoiceSettings.showEmail.label,
      description: t.invoiceSettings.showEmail.description,
    },
    {
      key: "show_qr",
      label: t.invoiceSettings.showQr.label,
      description: t.invoiceSettings.showQr.description,
    },
  ];

  /** One header line: the value when set, a muted note when blank. */
  const line = (value: string | null, label: string) =>
    value ? (
      <p className="text-muted-foreground">
        {label ? `${label}: ` : ""}
        {value}
      </p>
    ) : (
      <p className="text-muted-foreground">
        {label ? `${label}: ` : ""}
        {t.invoiceSettings.notSet}
      </p>
    );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col gap-3">
              {rows.map(({ key, label, description }) => (
                <div key={key} className="flex items-start gap-3">
                  <Input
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
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <div>
                    <Label htmlFor={`invoice.${key}`}>{label}</Label>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              {t.invoiceSettings.alwaysShown}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <h3 className="text-sm font-semibold">
              {t.invoiceSettings.previewTitle}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t.invoiceSettings.previewDescription}
            </p>
            <div className="mt-4 text-center text-sm">
              <p className="text-base font-bold uppercase tracking-wide">
                {t.sales.invoice}
              </p>
              <p className="text-base font-bold">{pharmacy.name}</p>
              {settings.show_address
                ? line(pharmacy.address, "")
                : null}
              {settings.show_phone ? (
                <p className="text-muted-foreground">{pharmacy.phone}</p>
              ) : null}
              {settings.show_drug_license
                ? line(
                    pharmacy.drug_license_no,
                    t.sales.drugLicense,
                  )
                : null}
              {settings.show_proprietor
                ? line(pharmacy.proprietor_name, t.sales.proprietor)
                : null}
              {settings.show_email ? line(pharmacy.email, "") : null}
              {settings.show_qr ? (
                <span className="mt-3 inline-flex size-24 flex-col items-center justify-center gap-1 rounded-xl border text-muted-foreground">
                  <QrCode className="size-8" aria-hidden="true" />
                  <span className="text-xs">
                    {t.invoiceSettings.showQr.label}
                  </span>
                </span>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
      {error ? (
        <p
          role="alert"
          className="flex items-center gap-2 text-sm text-destructive"
        >
          <CircleAlert className="size-4" aria-hidden="true" /> {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-brand-700">
          {t.common.saved}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? t.common.saving : t.common.save}
        </Button>
      </div>
    </form>
  );
}
