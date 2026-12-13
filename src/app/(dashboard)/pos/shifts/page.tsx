import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ShiftPanel } from "@/components/sales/shift-panel";
import { listShiftHistory } from "@/lib/server/shifts";
import { listBranches } from "@/lib/server/inventory";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { formatBDT } from "@/lib/money";
import { formatDateTimeBD } from "@/lib/dates";

/**
 * Shift page (migration 0042; moved off POS 2026-12-12 at the
 * owner's request — sidebar "Shift" beside POS): the open/close
 * card for the chosen branch on top, then recent closed shifts,
 * newest first — opening float, cash sales, expected cash, counted
 * cash and the over/short variance. Owner/Manager see every staff
 * member's shifts; Staff see only their own (enforced in the
 * database by RLS and again in the list query). When the migration
 * has not been applied yet the page says so instead of crashing.
 */
export default async function ShiftHistoryPage({
  searchParams,
}: {
  searchParams?: Promise<{ branch?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const [history, branches, t, locale] = await Promise.all([
    listShiftHistory(),
    listBranches(),
    getServerDictionary(),
    getServerLocale(),
  ]);
  const s = t.shifts;
  // Branches come default-first; ?branch= picks another. An unknown
  // id falls back to the default branch, never an error page.
  const branch =
    branches.find((b) => b.id === params.branch) ?? branches[0] ?? null;

  const varianceLabel = (variance: number): string => {
    if (variance > 0) return s.over.replace("{amount}", formatBDT(variance, locale));
    if (variance < 0) return s.short.replace("{amount}", formatBDT(-variance, locale));
    return s.exact;
  };

  return (
    <div>
      <PageHeader
        title={s.title}
        description={s.pageDescription}
        actions={
          <Button variant="outline" asChild>
            <Link href="/pos">
              <ArrowLeft aria-hidden="true" />
              {t.pages.pos.title}
            </Link>
          </Button>
        }
      />
      {branches.length > 1 && branch ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{t.inventory.branch}</span>
          {branches.map((b) => (
            <Button
              key={b.id}
              variant={b.id === branch.id ? "default" : "outline"}
              size="sm"
              asChild
            >
              <Link href={`/pos/shifts?branch=${b.id}`}>{b.name}</Link>
            </Button>
          ))}
        </div>
      ) : null}
      {branch ? (
        <ShiftPanel
          key={branch.id}
          branchId={branch.id}
          showHistoryLink={false}
        />
      ) : null}
      <h2 className="mb-3 text-base font-semibold">{s.historyTitle}</h2>
      {!history.available ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.notSetup}
          </CardContent>
        </Card>
      ) : history.shifts.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.noClosedShifts}
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {history.shifts.map((shift) => {
            const variance = Number(shift.variance ?? 0);
            const opener = shift.isOwn
              ? s.you
              : (shift.openerName ?? s.unknownStaff);
            return (
              <li key={shift.id}>
                <Card>
                  <CardContent className="space-y-2 pt-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium">
                        {opener}
                        {shift.branchName ? ` · ${shift.branchName}` : ""}
                      </p>
                      <Badge
                        variant={variance === 0 ? "secondary" : "outline"}
                        className={
                          variance > 0
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400"
                            : variance < 0
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : ""
                        }
                      >
                        {varianceLabel(variance)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {s.openedAt.replace(
                        "{time}",
                        formatDateTimeBD(shift.opened_at, locale),
                      )}
                      {" · "}
                      {shift.closed_at
                        ? s.closedAt.replace(
                            "{time}",
                            formatDateTimeBD(shift.closed_at, locale),
                          )
                        : ""}
                    </p>
                    <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                      <div className="rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                        <dt className="text-xs text-muted-foreground">
                          {s.openingFloat}
                        </dt>
                        <dd className="font-semibold">
                          {formatBDT(shift.opening_float, locale)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                        <dt className="text-xs text-muted-foreground">
                          {s.cashSales} ·{" "}
                          {s.cashSalesCount.replace(
                            "{n}",
                            String(shift.cash_sales_count ?? 0),
                          )}
                        </dt>
                        <dd className="font-semibold">
                          {formatBDT(shift.cash_sales_total ?? 0, locale)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                        <dt className="text-xs text-muted-foreground">
                          {s.expectedCash}
                        </dt>
                        <dd className="font-semibold">
                          {formatBDT(shift.expected_cash ?? 0, locale)}
                        </dd>
                      </div>
                      <div className="rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-950/60">
                        <dt className="text-xs text-muted-foreground">
                          {s.countedCash}
                        </dt>
                        <dd className="font-semibold">
                          {formatBDT(shift.counted_cash ?? 0, locale)}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
