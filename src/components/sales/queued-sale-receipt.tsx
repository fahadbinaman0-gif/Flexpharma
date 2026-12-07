"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatBDT } from "@/lib/money";
import { useLanguage } from "@/lib/i18n/language-context";
import type { QueuedSale } from "@/lib/offline/db";

/**
 * Offline receipt (2026-12-06): a sale queued offline has no server
 * invoice yet — the invoice only exists after the sync. The counter
 * still needs something to show the customer at once, so the sale
 * opens this receipt right after queueing (mirroring the online
 * sale → invoice flow), and every queued row has a Receipt button
 * to reopen it until the sale syncs. The prices are the FEFO prices
 * at queue time, display only — the server recomputes every price
 * at the sync, so the receipt says so and the final invoice may
 * differ by a few taka if the batches changed meanwhile.
 */

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type ReceiptLabels = {
  title: string;
  note: string;
  item: string;
  qty: string;
  price: string;
  subtotal: string;
  discount: string;
  total: string;
  paid: string;
  change: string;
  due: string;
  date: string;
  customer: string;
  thanks: string;
};

/** Pure, tested: the printable receipt as a standalone HTML page. */
export function queuedReceiptHtml(
  sale: QueuedSale,
  branchName: string,
  labels: ReceiptLabels,
): string {
  const subtotal = sale.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const change = Math.max(0, sale.paidAmount - sale.total);
  const due = Math.max(0, sale.total - sale.paidAmount);
  const when = new Date(sale.queuedAt).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const rows = sale.items
    .map(
      (item) =>
        `<tr><td>${esc(item.brandName)}</td><td style="text-align:center">${item.quantity}</td><td style="text-align:right">${esc(formatBDT(item.unitPrice))}</td><td style="text-align:right">${esc(formatBDT(item.unitPrice * item.quantity))}</td></tr>`,
    )
    .join("");
  const customer =
    sale.customerName.trim() !== "" ? esc(sale.customerName) : "Walk-in";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(labels.title)}</title><style>body{font-family:system-ui,sans-serif;max-width:320px;margin:0 auto;padding:16px;color:#111}h1{font-size:18px;text-align:center;margin:0 0 4px}p{text-align:center;margin:4px 0;font-size:13px}table{width:100%;border-collapse:collapse;font-size:13px;margin:12px 0}th,td{padding:4px 2px;border-bottom:1px solid #ddd;text-align:left}.tot{font-size:14px}.tot div{display:flex;justify-content:space-between;padding:2px 0}.note{font-size:12px;color:#555;text-align:center;margin-top:12px}</style></head><body><h1>${esc(branchName)}</h1><p>${esc(labels.title)} · ${esc(when)}</p><p>${esc(labels.customer)}: ${customer}</p><table><tr><th>${esc(labels.item)}</th><th style="text-align:center">${esc(labels.qty)}</th><th style="text-align:right">${esc(labels.price)}</th><th style="text-align:right">${esc(labels.total)}</th></tr>${rows}</table><div class="tot"><div><span>${esc(labels.subtotal)}</span><span>${esc(formatBDT(subtotal))}</span></div><div><span>${esc(labels.discount)}</span><span>${esc(formatBDT(sale.discount))}</span></div><div><strong><span>${esc(labels.total)}</span></strong><strong><span>${esc(formatBDT(sale.total))}</span></strong></div><div><span>${esc(labels.paid)}</span><span>${esc(formatBDT(sale.paidAmount))}</span></div>${change > 0 ? `<div><span>${esc(labels.change)}</span><span>${esc(formatBDT(change))}</span></div>` : ""}${due > 0 ? `<div><span>${esc(labels.due)}</span><span>${esc(formatBDT(due))}</span></div>` : ""}</div><p class="note">${esc(labels.note)}</p><p>${esc(labels.thanks)}</p></body></html>`;
}

export function QueuedSaleReceipt({
  sale,
  branchName,
  onClose,
}: {
  sale: QueuedSale;
  branchName: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const subtotal = sale.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const change = Math.max(0, sale.paidAmount - sale.total);
  const due = Math.max(0, sale.total - sale.paidAmount);
  const labels: ReceiptLabels = {
    title: t.pos.queuedReceiptPending,
    note: t.pos.queuedReceiptNote,
    item: t.sales.item,
    qty: t.sales.qty,
    price: t.sales.unitPrice,
    subtotal: t.pos.subtotal,
    discount: t.pos.discountLine,
    total: t.pos.totalToPay,
    paid: t.sales.paid,
    change: t.pos.change,
    due: t.customers.due,
    date: t.sales.date,
    customer: t.sales.customer,
    thanks: t.sales.thanks,
  };

  function printReceipt() {
    const win = window.open("", "_blank");
    if (!win) {
      toast.error(t.pos.printFailed);
      return;
    }
    win.document.write(queuedReceiptHtml(sale, branchName, labels));
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={t.pos.queuedReceipt}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-2xl bg-background p-4 shadow-xl sm:inset-0 sm:m-auto sm:h-fit sm:max-w-md sm:rounded-2xl">
        <div className="space-y-3">
          <div className="text-center">
            <p className="text-base font-bold">{branchName}</p>
            <p className="text-xs text-muted-foreground">
              {t.pos.queuedReceiptPending} ·{" "}
              {new Date(sale.queuedAt).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <p className="text-xs text-muted-foreground">
              {t.sales.customer}:{" "}
              {sale.customerName.trim() !== ""
                ? sale.customerName
                : t.pos.walkIn}
            </p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1 font-medium">{t.sales.item}</th>
                <th className="py-1 text-center font-medium">{t.sales.qty}</th>
                <th className="py-1 text-right font-medium">{t.sales.total}</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={item.medicineId} className="border-b">
                  <td className="py-2">
                    <span className="block font-medium">{item.brandName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatBDT(item.unitPrice)} × {item.quantity}
                    </span>
                  </td>
                  <td className="py-2 text-center">{item.quantity}</td>
                  <td className="py-2 text-right font-medium">
                    {formatBDT(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t.pos.subtotal}</dt>
              <dd className="font-medium">{formatBDT(subtotal)}</dd>
            </div>
            {sale.discount > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.discountLine}</dt>
                <dd className="font-medium">{formatBDT(sale.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-base">
              <dt className="font-semibold">{t.pos.totalToPay}</dt>
              <dd className="font-bold">{formatBDT(sale.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t.sales.paid}</dt>
              <dd className="font-medium">{formatBDT(sale.paidAmount)}</dd>
            </div>
            {change > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.change}</dt>
                <dd className="font-medium">{formatBDT(change)}</dd>
              </div>
            ) : null}
            {due > 0 ? (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.customers.due}</dt>
                <dd className="font-medium">{formatBDT(due)}</dd>
              </div>
            ) : null}
          </dl>
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            {t.pos.queuedReceiptNote}
          </p>
          <p className="text-center text-xs text-muted-foreground">
            {t.sales.thanks}
          </p>
          <div className="flex gap-2">
            <Button type="button" className="flex-1" onClick={printReceipt}>
              {t.sales.print}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={onClose}
            >
              {t.pos.browseMedicineDone}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
