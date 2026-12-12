import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { StockTakeCounting } from "@/components/stock-takes/stock-take-counting";
import { getStockTake } from "@/lib/server/stock-takes";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import { canApplyStockTake } from "@/lib/stock-take";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";

/**
 * One stock take: the counting screen while it is a draft (search,
 * per-batch counts that save as you go, live variance summary,
 * apply/discard), and the read-only record once completed.
 */
export default async function StockTakeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const s = t.stockTake;
  const [{ available, take, items }, membership] = await Promise.all([
    getStockTake(id),
    getActiveMembershipForUser(),
  ]);

  if (!available) {
    return (
      <div>
        <PageHeader title={s.title} description={s.description} />
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.notSetUp}
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!take) notFound();

  const statusLine =
    take.status === "completed" && take.completed_at
      ? `${s.completed} · ${s.completedOn.replace("{date}", formatDateBD(take.completed_at, locale))}`
      : `${s.draft} · ${s.startedOn.replace("{date}", formatDateBD(take.created_at, locale))}`;

  return (
    <div>
      <Button asChild variant="ghost" className="mb-2 -ml-2">
        <Link href="/stock-takes">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {s.backToStockTakes}
        </Link>
      </Button>
      <PageHeader
        title={take.name ?? s.unnamed}
        description={take.note ? `${statusLine} · ${take.note}` : statusLine}
      />
      <StockTakeCounting
        take={take}
        items={items}
        canApply={canApplyStockTake(membership?.role)}
      />
    </div>
  );
}
