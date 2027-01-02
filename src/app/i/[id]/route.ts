import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildInvoicePdf } from "@/lib/invoice-pdf";
import { resolveInvoiceSettings } from "@/lib/invoice-settings";
import { saleDueAmount } from "@/lib/invoice-due";
import type { SaleWithItems } from "@/lib/server/sales";

/**
 * Public invoice PDF (GET /i/[sale-id]). No login — the sale's
 * random UUID in the URL is the only key, exactly like the QR on a
 * printed invoice: whoever holds the receipt can open its PDF.
 * Reads through the service-role client because there is no user
 * session here; it returns one sale only, never a list.
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const admin = createAdminClient();
  const { data: sale, error } = await admin
    .from("sales")
    .select(
      "*, sale_items(id, sale_id, medicine_id, batch_id, batch_no, quantity, quantity_returned, unit_price, line_total, created_at, medicines(brand_name, generic_name, strength, dosage_form, manufacturer, pack_size))",
    )
    .eq("id", id)
    .single();
  if (error || !sale) {
    return new Response("Not found", { status: 404 });
  }
  const typedSale = sale as unknown as SaleWithItems;
  const { data: org } = await admin
    .from("organizations")
    .select(
      "name, phone, address, drug_license_no, proprietor_name, email, invoice_settings",
    )
    .eq("id", typedSale.organization_id)
    .single();
  if (!org) {
    return new Response("Not found", { status: 404 });
  }
  const { data: branch } = await admin
    .from("branches")
    .select("name")
    .eq("id", typedSale.branch_id)
    .single();
  // Current due, same definition as sale_due() on the sale detail
  // page: total − returns − net payments. The RPC itself needs a
  // signed-in module check, so the public route sums it directly
  // through the service-role client.
  const [{ data: returns }, { data: payments }] = await Promise.all([
    admin.from("sale_returns").select("refund_amount").eq("sale_id", id),
    admin
      .from("payments")
      .select("amount, direction")
      .eq("reference_type", "sale")
      .eq("reference_id", id),
  ]);
  const dueAmount = saleDueAmount(
    Number(typedSale.total),
    (returns ?? []).reduce((sum, r) => sum + Number(r.refund_amount), 0),
    (payments ?? []).reduce(
      (sum, p) =>
        sum + (p.direction === "in" ? Number(p.amount) : -Number(p.amount)),
      0,
    ),
  );
  const pdf = await buildInvoicePdf({
    sale: typedSale,
    pharmacy: org,
    branchName: branch?.name ?? "",
    dueAmount,
    settings: resolveInvoiceSettings(org.invoice_settings),
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${typedSale.invoice_no}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
