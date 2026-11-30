import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { expiryBucket } from "@/lib/validation/inventory";
import { listBatches } from "@/lib/server/inventory";

/**
 * Inventory list (Phase 3): every batch with expiry, prices and stock.
 * Expiry is colour-coded by bucket (expired / 30 / 60 / 90 days) — the
 * full expiry dashboard arrives in Phase 6. FEFO is only a suggestion:
 * the earliest-expiring batch with stock is the one to use first.
 */
const BUCKET_LABEL: Record<string, { label: string; className: string }> = {
  expired: {
    label: "Expired",
    className: "bg-red-100 text-red-800",
  },
  "30": {
    label: "Expiring ≤ 30 days",
    className: "bg-amber-100 text-amber-800",
  },
  "60": {
    label: "Expiring ≤ 60 days",
    className: "bg-yellow-100 text-yellow-800",
  },
  "90": {
    label: "Expiring ≤ 90 days",
    className: "bg-lime-100 text-lime-800",
  },
  ok: {
    label: "OK",
    className: "bg-emerald-100 text-emerald-800",
  },
};

export default async function InventoryPage() {
  const batches = await listBatches();
  const totalStock = batches.reduce((sum, b) => sum + b.quantity_on_hand, 0);

  return (
    <div>
      <PageHeader
        title="Inventory"
        description={`Batch-wise stock for every medicine. ${batches.length} ${batches.length === 1 ? "batch" : "batches"}, ${totalStock} units on hand.`}
      />
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        FEFO suggestion: the batch expiring first is used first. Expired
        batches are never suggested.
      </p>

      {batches.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No batches yet. Add a batch to start tracking stock.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Medicine
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Batch
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Expiry
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Selling
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Stock
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => {
                  const bucket = BUCKET_LABEL[expiryBucket(batch.expiry_date)];
                  return (
                    <tr key={batch.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/medicines/${batch.medicine_id}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {batch.medicines.brand_name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {[batch.medicines.generic_name, batch.medicines.strength]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/inventory/${batch.id}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {batch.batch_no}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {formatDateBD(batch.expiry_date)}{" "}
                        <span
                          className={`ml-1 rounded px-1.5 py-0.5 text-xs font-medium ${bucket.className}`}
                        >
                          {bucket.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">{formatBDT(batch.selling_price)}</td>
                      <td className="px-4 py-3">{batch.quantity_on_hand}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
