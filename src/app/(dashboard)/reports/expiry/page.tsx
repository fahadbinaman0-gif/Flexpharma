import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getExpiry } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { expiryBucketSchema } from "@/lib/validation/reports";

/**
 * Expiry report (Phase 6). Batches by bucket — already expired,
 * or expiring within 30 / 60 / 90 days — with the branch filter.
 * Expired batches are never sold: FEFO only ever suggests
 * unexpired batches with stock.
 */
const BUCKETS = [
  { key: "all", label: "All with stock" },
  { key: "expired", label: "Already expired" },
  { key: "30", label: "Within 30 days" },
  { key: "60", label: "Within 60 days" },
  { key: "90", label: "Within 90 days" },
  { key: "ok", label: "More than 90 days" },
] as const;

const BUCKET_LABEL: Record<string, string> = {
  expired: "Expired",
  "30": "Within 30 days",
  "60": "Within 60 days",
  "90": "Within 90 days",
  ok: "More than 90 days",
};

export default async function ExpiryReportPage({
  searchParams,
}: {
  searchParams?: Promise<{ bucket?: string; branchId?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const bucket = expiryBucketSchema.safeParse(params.bucket).success
    ? (params.bucket as "all" | "expired" | "30" | "60" | "90" | "ok")
    : "all";
  const branches = await listBranches();
  const branchId =
    params.branchId && branches.some((b) => b.id === params.branchId)
      ? params.branchId
      : null;
  const rows = await getExpiry(branchId, bucket);

  return (
    <div>
      <PageHeader
        title="Expiring & expired stock"
        description="Batches by expiry bucket. Expired batches are blocked from normal sales — record them as expired or damaged from the inventory page."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {BUCKETS.map((b) => (
          <Link
            key={b.key}
            href={`/reports/expiry?bucket=${b.key}${branchId ? `&branchId=${branchId}` : ""}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              bucket === b.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-background"
            }`}
            aria-current={bucket === b.key ? "page" : undefined}
          >
            {b.label}
          </Link>
        ))}
      </div>
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="bucket" value={bucket} />
        <label className="flex flex-col gap-1.5 text-sm" htmlFor="branchId">
          Branch
          <select
            id="branchId"
            name="branchId"
            defaultValue={branchId ?? ""}
            className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">All branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No batches in this bucket.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Medicine</th>
                  <th className="px-4 py-3 font-medium">Batch</th>
                  <th className="px-4 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 font-medium">Bucket</th>
                  <th className="px-4 py-3 text-right font-medium">Left</th>
                  <th className="px-4 py-3 text-right font-medium">Value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.batch_id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/${row.medicine_id}`}
                        className="underline"
                      >
                        {row.brand_name}
                        {row.strength ? ` ${row.strength}` : ""}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{row.batch_no}</td>
                    <td className="px-4 py-3">
                      {formatDateBD(row.expiry_date)}
                    </td>
                    <td className="px-4 py-3">
                      {BUCKET_LABEL[row.bucket] ?? row.bucket}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.quantity_on_hand}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(
                        row.quantity_on_hand * Number(row.purchase_price),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
