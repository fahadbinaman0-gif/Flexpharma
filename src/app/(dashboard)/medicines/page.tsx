import Link from "next/link";
import { FileSpreadsheet, LayoutGrid, Pill, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { MedicineLiveSearch } from "@/components/medicines/medicine-live-search";
import {
  countDemoMedicines,
  listBatches,
  listMedicines,
} from "@/lib/server/inventory";
import { summarizeMedicineStock } from "@/lib/medicine-stock-summary";
import { todayDhakaISO } from "@/lib/dates";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Medicines list (Phase 3) — the pharmacy's own catalogue.
 * Search by name or barcode, add / edit / view. Adding needs the
 * Medicines module switched on for the role by the Owner (the
 * module switch is the authority — a Staff member whose Owner
 * switched Medicines ON can add, one whose switch is OFF cannot).
 * Enforced by the server actions as well as by hiding the buttons here.
 *
 * The search is live: the whole list loads with the page and the
 * search box filters it instantly as the user types (see
 * MedicineLiveSearch) — no Enter key, no page refresh.
 */
export default async function MedicinesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const q = params.q ?? "";
  const [medicines, batches, demoCount, role, membership] =
    await Promise.all([
      listMedicines(),
      listBatches(),
      countDemoMedicines(),
      getCurrentRole(),
      getActiveMembershipForUser(),
    ]);
  const stockSummaries = summarizeMedicineStock(
    medicines,
    batches,
    todayDhakaISO(),
  );
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  const canImport =
    membership !== null &&
    role !== null &&
    role !== "staff" &&
    canManage &&
    (await canPerformForOrg(
      membership.organization_id,
      role,
      "inventory.manage",
    ));
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.medicines.title}
        description={t.pages.medicines.description}
        actions={
          <span className="flex max-w-full flex-wrap gap-1.5">
            {canManage ? (
              <Button asChild size="sm" className="rounded-full px-4">
                <Link href="/medicines/new">
                  <Plus className="size-4" aria-hidden="true" /> {t.inventory.addMedicine}
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="secondary" size="sm" className="rounded-full px-3">
              <Link href="/medicines/catalog">{t.catalog.browseCatalog}</Link>
            </Button>
            {canImport ? (
              <Button asChild variant="secondary" size="sm" className="rounded-full px-3">
                <Link href="/setup">
                  <LayoutGrid className="size-4" aria-hidden="true" />{" "}
                  {t.welcomeSetup.setupButton}
                </Link>
              </Button>
            ) : null}
            {canImport ? (
              <Button asChild variant="secondary" size="sm" className="rounded-full px-3">
                <Link href="/medicines/import">
                  <FileSpreadsheet className="size-4" aria-hidden="true" />{" "}
                  {t.medicineImport.importButton}
                </Link>
              </Button>
            ) : null}
            {canManage ? (
              <Button asChild variant="secondary" size="sm" className="rounded-full px-3">
                <Link href="/pos?primary=1">
                  <Pill className="size-4" aria-hidden="true" />{" "}
                  {t.pos.primaryMedicinesHeading}
                </Link>
              </Button>
            ) : null}
          </span>
        }
      />

      <MedicineLiveSearch
        initialMedicines={medicines}
        initialQuery={q}
        demoCount={demoCount}
        canManage={canManage}
        stockSummaries={stockSummaries}
      />
    </div>
  );
}
