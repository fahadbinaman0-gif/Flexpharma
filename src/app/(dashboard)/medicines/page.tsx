import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { MedicineLiveSearch } from "@/components/medicines/medicine-live-search";
import {
  countDemoMedicines,
  listMedicines,
} from "@/lib/server/inventory";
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
  const medicines = await listMedicines();
  const demoCount = await countDemoMedicines();
  const role = await getCurrentRole();
  const membership = await getActiveMembershipForUser();
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.medicines.title}
        description={t.pages.medicines.description}
        actions={
          <span className="flex gap-2">
            <Button asChild variant="secondary">
              <Link href="/medicines/catalog">{t.catalog.browseCatalog}</Link>
            </Button>
            {canManage ? (
              <Button asChild>
                <Link href="/medicines/new">
                  <Plus className="size-4" aria-hidden="true" /> {t.inventory.addMedicine}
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
      />
    </div>
  );
}
