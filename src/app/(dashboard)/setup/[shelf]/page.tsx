import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ShelfDetail } from "@/components/setup/shelf-detail";
import { getServerDictionary } from "@/lib/i18n/server";
import { SHELF_LABEL_KEYS, getShelf } from "@/lib/shelf-setup";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { canUseShelfSetup, getShelfRows } from "@/lib/server/shelf-setup";

/**
 * One shelf to set up: tick the medicines you stock and enter
 * quantity, price and expiry. Same gate as the welcome page and
 * the Excel import (both module switches + Owner/Manager); the
 * submit action re-checks everything and re-derives each row's
 * state from fresh reads.
 */
export default async function ShelfPage({
  params,
}: {
  params: Promise<{ shelf: string }>;
}) {
  await connection();
  const { shelf: shelfId } = await params;
  const shelf = getShelf(shelfId);
  if (!shelf) notFound();
  const t = await getServerDictionary();
  const s = t.welcomeSetup;
  const labels = s.shelves[SHELF_LABEL_KEYS[shelf.id]];
  const allowed = await canUseShelfSetup();

  const header = (
    <PageHeader
      title={labels.name}
      description={labels.hint}
      actions={
        <Button asChild variant="secondary">
          <Link href="/setup">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {s.backToSetup}
          </Link>
        </Button>
      }
    />
  );

  if (!allowed) {
    return (
      <div className="min-w-0">
        {header}
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.forbidden}
          </CardContent>
        </Card>
      </div>
    );
  }

  const [data, role] = await Promise.all([
    getShelfRows(shelf.id),
    getCurrentRole(),
  ]);
  if (!data) notFound();

  return (
    <div className="min-w-0">
      {header}
      <ShelfDetail
        shelfId={shelf.id}
        rows={data.rows}
        branchName={data.branchName}
        canViewCost={canPerform(role, "cost.view")}
      />
    </div>
  );
}
