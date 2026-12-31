import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { getExpiry } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import { formatDateBD, todayDhakaISO } from "@/lib/dates";
import { expiryBucketSchema } from "@/lib/validation/reports";
import { getServerDictionary } from "@/lib/i18n/server";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Expiry report (Phase 6, redesigned in R3 from the ShelfLifePro
 * reference): four urgency cards — expired, urgent (within 30 days),
 * soon (31–60), watch (61–90) — each with its batch count and stock
 * value at cost, plus a bar showing how the at-risk value splits
 * across the four. Expired batches are never sold: FEFO only ever
 * suggests unexpired batches with stock.
 */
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
  const [rows, allRows] = await Promise.all([
    getExpiry(branchId, bucket),
    getExpiry(branchId, "all"),
  ]);
  const t = await getServerDictionary();
  // Cost visibility (Feature 8): every "value at cost" on this
  // page — the per-bucket card values, the proportional bar, and
  // the table's Value column — is Owner-only. Other roles see the
  // batch counts and the expiry detail, nothing cost-derived.
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");
  const today = todayDhakaISO();
  const buckets = [
    { key: "all", label: t.reports.bucketAll },
    { key: "expired", label: t.reports.bucketExpired },
    { key: "30", label: t.reports.within30 },
    { key: "60", label: t.reports.within60 },
    { key: "90", label: t.reports.within90 },
    { key: "ok", label: t.reports.moreThan90 },
  ] as const;
  const bucketLabel: Record<string, string> = {
    expired: t.inventory.expiredStock,
    "30": t.reports.within30,
    "60": t.reports.within60,
    "90": t.reports.within90,
    ok: t.reports.moreThan90,
  };
  const cardDefs = [
    {
      key: "expired",
      label: t.reports.bucketExpired,
      pill: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
      bar: "bg-red-500",
    },
    {
      key: "30",
      label: t.reports.urgent,
      pill: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
      bar: "bg-amber-500",
    },
    {
      key: "60",
      label: t.reports.soon,
      pill: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
      bar: "bg-yellow-500",
    },
    {
      key: "90",
      label: t.reports.watch,
      pill: "bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-300",
      bar: "bg-lime-500",
    },
  ] as const;
  const cards = cardDefs.map((def) => {
    const inBucket = allRows.filter((row) => row.bucket === def.key);
    return {
      ...def,
      count: inBucket.length,
      value: canViewCost
        ? inBucket.reduce(
            (sum, row) => sum + row.quantity_on_hand * Number(row.purchase_price),
            0,
          )
        : 0,
    };
  });
  const totalAtRisk = cards.reduce((sum, card) => sum + card.value, 0);

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.expiry.title}
        description={t.reports.expiryDesc}
      />

      <div className="mb-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.key}
            href={`/reports/expiry?bucket=${card.key}${branchId ? `&branchId=${branchId}` : ""}`}
            aria-current={bucket === card.key ? "page" : undefined}
            className={`rounded-2xl border border-brand-100 bg-card shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)] transition-all hover:-translate-y-0.5 hover:shadow-lg ${bucket === card.key ? "ring-2 ring-brand-700" : ""}`}
          >
            <CardContent className="space-y-1 p-3.5">
              <span
                className={`inline-block max-w-full break-words rounded px-1.5 py-0.5 text-left text-xs font-medium leading-tight ${card.pill}`}
              >
                {card.label}
              </span>
              <p className="text-xl font-bold tabular-nums sm:text-2xl">{card.count}</p>
              {canViewCost ? (
                <p className="break-words text-[13px] tabular-nums text-muted-foreground">
                  {t.reports.expiryValue}: {formatBDT(card.value)}
                </p>
              ) : null}
            </CardContent>
          </Link>
        ))}
      </div>
      {canViewCost && totalAtRisk > 0 ? (
        <div
          className="mb-4 flex h-2 overflow-hidden rounded-full bg-muted"
          aria-hidden="true"
        >
          {cards.map((card) =>
            card.value > 0 ? (
              <div
                key={card.key}
                className={card.bar}
                style={{ width: `${(card.value / totalAtRisk) * 100}%` }}
              />
            ) : null,
          )}
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap gap-1.5">
        {buckets.map((b) => (
          <Link
            key={b.key}
            href={`/reports/expiry?bucket=${b.key}${branchId ? `&branchId=${branchId}` : ""}`}
            className={`rounded-full border px-2.5 py-1.5 text-[13px] ${
              bucket === b.key
                ? "border-brand-800 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
                : "border-brand-200 bg-white text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950"
            }`}
            aria-current={bucket === b.key ? "page" : undefined}
          >
            {b.label}
          </Link>
        ))}
      </div>
      <form method="get" className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2.5 rounded-2xl border border-brand-100 bg-card p-3 shadow-sm sm:flex sm:flex-wrap">
        <input type="hidden" name="bucket" value={bucket} />
        <label className="flex min-w-0 flex-col gap-1.5 text-sm sm:flex-1" htmlFor="branchId">
          {t.reports.branch}
          <PremiumSelect
            id="branchId"
            name="branchId"
            defaultValue={branchId ?? ""}
            className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">{t.reports.allBranches}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </PremiumSelect>
        </label>
        <Button type="submit" variant="secondary" className="h-10">
          {t.reports.show}
        </Button>
      </form>
      {rows.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.reports.noBatchesBucket}
          </CardContent>
        </Card>
      ) : (
        <>
        <div className="flex flex-col gap-2.5 md:hidden">
          {rows.map((row) => {
            const days = Math.round(
              (Date.parse(row.expiry_date) - Date.parse(today)) / 86_400_000,
            );
            return (
              <Card key={row.batch_id} className="min-w-0">
                <CardContent className="p-3.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/medicines/${row.medicine_id}`}
                        className="block truncate text-[15px] font-semibold hover:underline"
                      >
                        {medicineDisplayName(row.brand_name, row.strength)}
                      </Link>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {t.inventory.batchNo} {row.batch_no}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      {bucketLabel[row.bucket] ?? row.bucket}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 border-t pt-2.5">
                    <span className="min-w-0 text-[13px]">
                      {formatDateBD(row.expiry_date)}
                      <span
                        className={`block text-xs ${
                          days <= 30
                            ? "font-medium text-red-700 dark:text-red-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {days < 0
                          ? t.dashboard.expiredDaysAgo.replace(
                              "{n}",
                              String(-days),
                            )
                          : t.dashboard.daysLeft.replace("{n}", String(days))}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[11px] text-muted-foreground">
                        {t.reports.leftHeader}
                      </span>
                      <span className="block text-[15px] font-bold tabular-nums">
                        {row.quantity_on_hand}
                      </span>
                      {canViewCost ? (
                        <span className="block break-words text-[13px] tabular-nums text-muted-foreground">
                          {formatBDT(
                            row.quantity_on_hand * Number(row.purchase_price),
                          )}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <Card className="hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.medicine}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.batchNo}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.expiryDate}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.reports.bucketHeader}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.leftHeader}
                  </th>
                  {canViewCost ? (
                    <th className="px-4 py-3 text-right font-medium">
                      {t.reports.valueHeader}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const days = Math.round(
                    (Date.parse(row.expiry_date) - Date.parse(today)) /
                      86_400_000,
                  );
                  return (
                    <tr key={row.batch_id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/medicines/${row.medicine_id}`}
                          className="underline"
                        >
                          {medicineDisplayName(row.brand_name, row.strength)}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{row.batch_no}</td>
                      <td className="px-4 py-3">
                        {formatDateBD(row.expiry_date)}
                        <span
                          className={`block text-xs ${
                            days <= 30
                              ? "font-medium text-red-700 dark:text-red-400"
                              : "text-muted-foreground"
                          }`}
                        >
                          {days < 0
                            ? t.dashboard.expiredDaysAgo.replace(
                                "{n}",
                                String(-days),
                              )
                            : t.dashboard.daysLeft.replace("{n}", String(days))}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {bucketLabel[row.bucket] ?? row.bucket}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.quantity_on_hand}
                      </td>
                      {canViewCost ? (
                        <td className="px-4 py-3 text-right">
                          {formatBDT(
                            row.quantity_on_hand * Number(row.purchase_price),
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        </>
      )}
    </div>
  );
}
