"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatBDT } from "@/lib/money";
import { formatDateTimeBD } from "@/lib/dates";
import type { SaleWithItems } from "@/lib/server/sales";

/**
 * Printable invoice (Phase 5). Two layouts: thermal 80mm for the
 * receipt printer, and A4 for a full page. The browser's print dialog
 * does the printing — window.print() — with the app shell hidden by
 * print:hidden, so only the invoice reaches the paper.
 */
export function InvoiceView({
  sale,
  pharmacyName,
  pharmacyPhone,
  pharmacyAddress,
  branchName,
}: {
  sale: SaleWithItems;
  pharmacyName: string;
  pharmacyPhone: string;
  pharmacyAddress: string | null;
  branchName: string;
}) {
  const [format, setFormat] = useState<"thermal" | "a4">("thermal");
  const isReturned = sale.status === "returned";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex rounded-md border">
          <button
            type="button"
            onClick={() => setFormat("thermal")}
            className={
              format === "thermal"
                ? "rounded-l-md bg-brand-700 px-3 py-2 text-sm font-medium text-white"
                : "rounded-l-md px-3 py-2 text-sm hover:bg-muted/50"
            }
          >
            Thermal 80mm
          </button>
          <button
            type="button"
            onClick={() => setFormat("a4")}
            className={
              format === "a4"
                ? "rounded-r-md bg-brand-700 px-3 py-2 text-sm font-medium text-white"
                : "rounded-r-md px-3 py-2 text-sm hover:bg-muted/50"
            }
          >
            A4
          </button>
        </div>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden="true" /> Print
        </Button>
      </div>

      <Card
        className={
          format === "thermal"
            ? "mx-auto w-[80mm] print:w-[80mm] print:border-0 print:shadow-none"
            : "mx-auto w-full max-w-[210mm] print:border-0 print:shadow-none"
        }
      >
        <CardContent className="pt-6 text-sm">
          <div className="text-center">
            <p className="text-base font-bold">{pharmacyName}</p>
            {pharmacyAddress ? <p className="text-muted-foreground">{pharmacyAddress}</p> : null}
            <p className="text-muted-foreground">
              {branchName}
              {pharmacyPhone ? ` · ${pharmacyPhone}` : ""}
            </p>
          </div>

          <div className="mt-4 space-y-0.5 border-t pt-3">
            <p className="flex justify-between">
              <span className="text-muted-foreground">Invoice</span>
              <span className="font-medium">{sale.invoice_no}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{formatDateTimeBD(sale.created_at)}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted-foreground">Customer</span>
              <span>{sale.customer_name ?? "Walk-in"}</span>
            </p>
            {sale.customer_phone ? (
              <p className="flex justify-between">
                <span className="text-muted-foreground">Phone</span>
                <span>{sale.customer_phone}</span>
              </p>
            ) : null}
            <p className="flex justify-between">
              <span className="text-muted-foreground">Payment</span>
              <span className="capitalize">{sale.payment_method}</span>
            </p>
            {isReturned ? (
              <p className="pt-1 text-center font-bold uppercase tracking-wide text-destructive">
                Returned
              </p>
            ) : null}
          </div>

          <table className="mt-4 w-full text-left">
            <thead>
              <tr className="border-y text-muted-foreground">
                <th scope="col" className="py-2 pr-2 font-medium">
                  Item
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Qty
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {sale.sale_items.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="py-2 pr-2">
                    <span className="block font-medium">
                      {item.medicines.brand_name}
                      {item.medicines.strength ? ` ${item.medicines.strength}` : ""}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Batch {item.batch_no} · {formatBDT(item.unit_price)} each
                    </span>
                  </td>
                  <td className="py-2 text-right">{item.quantity}</td>
                  <td className="py-2 text-right">{formatBDT(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-4 space-y-1 border-t pt-3">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>{formatBDT(sale.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Discount</dt>
              <dd>− {formatBDT(sale.discount)}</dd>
            </div>
            <div className="flex justify-between text-base font-bold">
              <dt>Total</dt>
              <dd>{formatBDT(sale.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Paid ({sale.payment_method})</dt>
              <dd>{formatBDT(sale.paid_amount)}</dd>
            </div>
          </dl>

          <p className="mt-4 border-t pt-3 text-center text-xs text-muted-foreground">
            Thank you. Please check your medicines before leaving.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
