import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { NewStockTakeForm } from "@/components/stock-takes/new-stock-take-form";
import { listStockTakes } from "@/lib/server/stock-takes";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";

/**
 * Stock takes list: start a session, resume a draft count, or open
 * a completed record. Access follows the Owner's Inventory module
 * switch: the dashboard layout refuses direct visits when it is
 * off, and the server reads re-check it. Before migration 0046 is
 * applied the tables are missing and the page shows a clear "not
 * set up yet" state instead of crashing.
 */
export default async function StockTakesPage() {
  await connection();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const s = t.stockTake;
  const { available, entries } = await listStockTakes();

  return (
    <div>
      <PageHeader title={s.title} description={s.description} />

      {!available ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {s.notSetUp}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="p-4">
              <h2 className="mb-3 text-base font-semibold">
                {s.newStockTake}
              </h2>
              <NewStockTakeForm />
            </CardContent>
          </Card>

          {entries.length === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
                {s.noStockTakes}
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-2">
              {entries.map(
                ({ take, batchesTotal, batchesCounted, batchesWithVariance }) => (
                  <Link
                    key={take.id}
                    href={`/stock-takes/${take.id}`}
                    className="block min-w-0 rounded-2xl border bg-card px-3.5 py-3 shadow-sm transition hover:shadow"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {take.name ?? s.unnamed}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {take.status === "completed" && take.completed_at
                            ? s.completedOn.replace(
                                "{date}",
                                formatDateBD(take.completed_at, locale),
                              )
                            : s.startedOn.replace(
                                "{date}",
                                formatDateBD(take.created_at, locale),
                              )}
                          {" · "}
                          {s.progress
                            .replace("{counted}", String(batchesCounted))
                            .replace("{total}", String(batchesTotal))}
                          {batchesWithVariance > 0
                            ? ` · ${s.varianceBatches.replace("{n}", String(batchesWithVariance))}`
                            : ""}
                        </p>
                        {batchesTotal > 0 ? (
                          <div
                            className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-valuenow={batchesCounted}
                            aria-valuemin={0}
                            aria-valuemax={batchesTotal}
                            aria-label={s.progress
                              .replace("{counted}", String(batchesCounted))
                              .replace("{total}", String(batchesTotal))}
                          >
                            <div
                              className={`h-full rounded-full ${
                                take.status === "completed"
                                  ? "bg-emerald-500"
                                  : "bg-amber-500"
                              }`}
                              style={{
                                width: `${Math.min(100, Math.round((batchesCounted / batchesTotal) * 100))}%`,
                              }}
                            />
                          </div>
                        ) : null}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                          take.status === "draft"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        }`}
                      >
                        {take.status === "draft" ? s.draft : s.completed}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                ),
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
