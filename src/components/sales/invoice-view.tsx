"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatTimeBD } from "@/lib/dates";
import { invoiceMedicineName } from "@/lib/medicine-labels";
import { hasInvoiceDue } from "@/lib/invoice-due";
import { invoiceItemDetailLine } from "@/lib/invoice-items";
import {
  invoiceContactLine,
  type InvoiceSettings,
} from "@/lib/invoice-settings";
import { useLanguage } from "@/lib/i18n/language-context";
import type { SaleWithItems } from "@/lib/server/sales";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Printable invoice (Phase 5). Two layouts: thermal 80mm for the
 * receipt printer, and A4 for a full page. The browser's print dialog
 * does the printing — window.print() — with the app shell hidden by
 * print:hidden, so only the invoice reaches the paper.
 *
 * Which header lines appear is the Owner's choice (Settings →
 * Invoice): the pharmacy name is always shown, every other line and
 * the QR code follow `settings`.
 */
export function InvoiceView({
  sale,
  pharmacyName,
  pharmacyPhone,
  pharmacyAddress,
  drugLicense,
  proprietorName,
  pharmacyEmail,
  branchName,
  qrDataUrl,
  publicUrl,
  dueAmount,
  settings,
}: {
  sale: SaleWithItems;
  pharmacyName: string;
  pharmacyPhone: string;
  pharmacyAddress: string | null;
  drugLicense?: string | null;
  proprietorName?: string | null;
  pharmacyEmail?: string | null;
  branchName: string;
  /** QR image (data URL) drawn on the server; omitted when the
   * invoice is rendered without one. */
  qrDataUrl?: string;
  /** Public invoice URL (/i/[id]) shared over WhatsApp; the button
   * is hidden when it is absent. */
  publicUrl?: string;
  /** Current due (sale_due: total − returns − net payments), as on
   * the sale detail page. Falls back to total − paid when omitted. */
  dueAmount?: number;
  settings: InvoiceSettings;
}) {
  const { t } = useLanguage();
  const [format, setFormat] = useState<"thermal" | "a4">("thermal");
  const isReturned = sale.status === "returned";
  // Due row (owner, 2026-12-31): due customers' invoices show what
  // is still owed. Current due, matching sale detail; fully paid
  // sales show no Due row at all.
  const due =
    dueAmount ?? Math.max(Number(sale.total) - Number(sale.paid_amount), 0);
  const showDue = sale.status === "completed" && hasInvoiceDue(due);

  // WhatsApp share goes straight to the customer's own number
  // (Fahad, 2026-12-16): wa.me/<880…>?text=… opens that chat. The
  // normaliser is strict — only a valid Bangladeshi mobile is
  // embedded; walk-ins and malformed numbers fall back to the
  // generic share picker.
  const whatsappUrl = publicUrl
    ? buildWhatsAppShareUrl(
        t.sales.shareWhatsAppText
          .replace("{invoice}", sale.invoice_no)
          .replace("{pharmacy}", pharmacyName)
          .replace("{total}", formatBDT(sale.total))
          .replace(
            "{due}",
            showDue
              ? t.sales.shareWhatsAppDue.replace("{due}", formatBDT(due))
              : "",
          )
          .replace("{url}", publicUrl),
        sale.customer_phone,
      )
    : null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex rounded-xl border border-brand-200 bg-brand-50 p-1">
          <button
            type="button"
            onClick={() => setFormat("thermal")}
            className={
              format === "thermal"
                ? "rounded-lg bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-3 py-2 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
                : "rounded-lg px-3 py-2 text-sm text-brand-800 hover:bg-white hover:shadow-sm dark:hover:bg-brand-950"
            }
          >
            Thermal 80mm
          </button>
          <button
            type="button"
            onClick={() => setFormat("a4")}
            className={
              format === "a4"
                ? "rounded-lg bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-3 py-2 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
                : "rounded-lg px-3 py-2 text-sm text-brand-800 hover:bg-white hover:shadow-sm dark:hover:bg-brand-950"
            }
          >
            A4
          </button>
        </div>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" /> {t.sales.print}
        </Button>
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={t.sales.shareWhatsApp}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
          >
            <WhatsappIcon className="size-5" /> {t.sales.shareWhatsApp}
          </a>
        ) : null}
      </div>

      <Card
        className={
          format === "thermal"
            ? "mx-auto w-full max-w-[80mm] print:w-[80mm] print:border-0 print:shadow-none"
            : "mx-auto w-full max-w-[210mm] print:border-0 print:shadow-none"
        }
      >
        <CardContent className="px-4 pb-4 pt-4 text-sm leading-snug">
          <div className="text-center">
            <p className="text-base font-bold uppercase tracking-wide">
              {t.sales.invoice}
            </p>
            <p className="text-base font-bold">{pharmacyName}</p>
            {settings.show_address && pharmacyAddress ? (
              <p className="text-muted-foreground">{pharmacyAddress}</p>
            ) : null}
            {invoiceContactLine({
              settings,
              branchName,
              pharmacyName,
              phone: pharmacyPhone,
              mobileLabel: t.sales.mobile,
            }) ? (
              <p className="text-muted-foreground">
                {invoiceContactLine({
                  settings,
                  branchName,
                  pharmacyName,
                  phone: pharmacyPhone,
                  mobileLabel: t.sales.mobile,
                })}
              </p>
            ) : null}
            {settings.show_drug_license && drugLicense ? (
              <p className="text-muted-foreground">
                {t.sales.drugLicense}: {drugLicense}
              </p>
            ) : null}
            {settings.show_proprietor && proprietorName ? (
              <p className="text-muted-foreground">
                {t.sales.proprietor}: {proprietorName}
              </p>
            ) : null}
            {settings.show_email && pharmacyEmail ? (
              <p className="text-muted-foreground">{pharmacyEmail}</p>
            ) : null}
          </div>

          <div className="mt-3 space-y-0 border-t border-dashed pt-2">
            {/* Invoice number left-aligned (owner, 2026-12-31); header stays centred. */}
            <p className="break-words text-left font-medium">{sale.invoice_no}</p>
            <p className="flex justify-between">
              <span>
                <span className="text-muted-foreground">
                  {t.sales.date}:{" "}
                </span>
                {formatDateBD(sale.created_at)}
              </span>
              <span>{formatTimeBD(sale.created_at)}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">
                {t.sales.customer}
              </span>
              <span>{sale.customer_name ?? t.sales.walkIn}</span>
            </p>
            {sale.customer_phone ? (
              <p className="flex justify-between">
                <span className="text-muted-foreground">
                  {t.branches.phoneHeader}
                </span>
                <span>{formatPhoneDisplay(sale.customer_phone)}</span>
              </p>
            ) : null}
            <p className="flex justify-between">
              <span className="text-muted-foreground">
                {t.sales.payment}
              </span>
              <span>
                {
                  t.purchases[
                    sale.payment_method as
                      | "cash"
                      | "bkash"
                      | "nagad"
                      | "card"
                      | "other"
                  ]
                }
              </span>
            </p>
            {isReturned ? (
              <p className="pt-1 text-center font-bold uppercase tracking-wide text-destructive">
                {t.sales.returned}
              </p>
            ) : null}
          </div>

          <table className="mt-2.5 w-full text-left">
            <thead>
              <tr className="border-y text-muted-foreground">
                {/* Serial number (owner, 2027-01-01): small No.
                    column so items are easy to find/count. */}
                <th scope="col" className="w-7 py-1 pr-1 font-medium">
                  {t.sales.serial}
                </th>
                <th scope="col" className="py-1 pr-2 font-medium">
                  {/* Item count in the header (owner, 2027-01-01):
                      "Item (3)" — total distinct items at a glance. */}
                  {t.sales.item} ({sale.sale_items.length})
                </th>
                <th scope="col" className="py-1 pl-2 text-right font-medium">
                  {t.sales.qty}
                </th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">
                  {t.subscription.amount}
                </th>
              </tr>
            </thead>
            {/* Compact rows (owner, 2026-12-31): thinner medicine
                rows so the invoice takes less paper/screen — small
                padding and tight leading, each-price kept. */}
            <tbody>
              {sale.sale_items.map((item, index) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="w-7 py-1 pr-1 align-top text-[12px] text-muted-foreground">
                    {index + 1}
                  </td>
                  <td className="min-w-0 break-words py-1 pr-2 align-top">
                    <span className="block text-[13px] font-medium leading-tight">
                      {invoiceMedicineName(
                        item.medicines.brand_name,
                        item.medicines.strength,
                        item.medicines.dosage_form,
                      )}
                    </span>
                    <span className="block text-[11px] leading-tight text-muted-foreground">
                      {invoiceItemDetailLine({
                        itemCount: sale.sale_items.length,
                        eachLabel: `${formatBDT(item.unit_price)} ${t.pos.each}`,
                        company: item.medicines.manufacturer,
                      })}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-1 pl-2 text-right align-top">
                    {item.quantity}
                  </td>
                  <td className="py-1 pl-3 text-right align-top">{formatBDT(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-2.5 space-y-0.5 border-t pt-2">
            <div className="flex justify-between">
              <dt className="whitespace-nowrap text-muted-foreground">{t.pos.subtotal}</dt>
              <dd>{formatBDT(sale.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="whitespace-nowrap text-muted-foreground">{t.pos.discount}</dt>
              <dd>− {formatBDT(sale.discount)}</dd>
            </div>
            <div className="flex justify-between text-base font-bold">
              <dt className="whitespace-nowrap">{t.sales.total}</dt>
              <dd>{formatBDT(sale.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="whitespace-nowrap text-muted-foreground">
                {t.sales.paid} (
                {
                  t.purchases[
                    sale.payment_method as
                      | "cash"
                      | "bkash"
                      | "nagad"
                      | "card"
                      | "other"
                  ]
                }
                )
              </dt>
              <dd>{formatBDT(sale.paid_amount)}</dd>
            </div>
            {showDue ? (
              <div className="flex justify-between text-base font-bold text-red-600 print:text-black">
                <dt className="whitespace-nowrap">{t.sales.due}</dt>
                <dd>{formatBDT(due)}</dd>
              </div>
            ) : null}
          </dl>

          {settings.show_qr && qrDataUrl ? (
            <div className="mt-3 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- the QR is a generated data URL; next/image cannot optimize it. */}
              <img src={qrDataUrl} alt="" className="h-[120px] w-[120px]" />
            </div>
          ) : null}

          <p className="mt-3 border-t pt-2 text-center text-xs text-muted-foreground">
            {t.sales.thanks}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
