import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { getPurchasesSummary } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Purchases report (Phase 6). Confirmed purchases for a date
 * range: total, paid and still due. Draft and reversed purchases
 * are not counted. The per-purchase detail lives on /purchases.
 */
export default async function PurchasesReportPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string; to?: string; branchId?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const branches = await listBranches();
  const { from, to, branchId } = parseReportParams(
    params,
    branches.map((b) => b.id),
  );
  const summary = await getPurchasesSummary(branchId, from, to);
  const t = await getServerDictionary();

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.purchases.title}
        description={t.reports.purchasesDesc
          .replace("{from}", formatDateBD(from))
          .replace("{to}", formatDateBD(to))}
      />
      <ReportFilterForm
        action="/reports/purchases"
        from={from}
        to={to}
        branchId={branchId}
        branches={branches}
      />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.totalPurchases}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.total)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.purchases.paid}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.paid)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.stillDue}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.outstanding)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.pages.purchases.title}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {summary.purchase_count}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
