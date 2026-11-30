import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PosScreen } from "@/components/sales/pos-screen";
import { listBranches } from "@/lib/server/inventory";
import { listSellableMedicines, listTodaySales } from "@/lib/server/sales";
import { formatBDT } from "@/lib/money";

/**
 * POS (Phase 5). The counter screen: search, cart, full payment,
 * complete sale. Totals are shown for the counter and recomputed by
 * the database at the sale.
 */
export default async function PosPage() {
  const [branches, sellable, todaySales] = await Promise.all([
    listBranches(),
    listSellableMedicines(),
    listTodaySales(),
  ]);
  const todayTotal = todaySales.reduce(
    (sum, sale) => sum + Number(sale.total),
    0,
  );

  return (
    <div>
      <PageHeader
        title="POS"
        description="Fast, reliable point of sale. Search a medicine, add it to the cart, take full payment."
        actions={
          <Button variant="secondary" asChild>
            <Link href="/sales">All sales</Link>
          </Button>
        }
      />
      {branches.length === 0 || sellable.length === 0 ? (
        <Card className="mb-4">
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {sellable.length === 0 ? (
              <>
                No medicine has sellable stock yet. Add a medicine and a
                batch first — or load the clearly-marked demo data from the{" "}
                <Link href="/medicines" className="font-medium text-brand-700 hover:underline">
                  Medicines
                </Link>{" "}
                page to try the counter.
              </>
            ) : (
              "Your pharmacy has no branch yet."
            )}
          </CardContent>
        </Card>
      ) : null}
      {todaySales.length > 0 ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Today: {todaySales.length} sale{todaySales.length === 1 ? "" : "s"}{" "}
          · {formatBDT(todayTotal)}
        </p>
      ) : null}
      <PosScreen branches={branches} sellable={sellable} />
    </div>
  );
}
