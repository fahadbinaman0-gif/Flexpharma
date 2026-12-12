import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { MedicineImport } from "@/components/medicines/medicine-import";
import { getServerDictionary } from "@/lib/i18n/server";
import { listBranches } from "@/lib/server/inventory";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";

/**
 * Excel / CSV medicine import. Needs BOTH the Medicines and the
 * Inventory module switches and an Owner/Manager role (the database
 * refuses Staff medicine/batch writes); the server actions re-check
 * all of it, this page only decides what to render.
 */
export default async function MedicineImportPage() {
  await connection();
  const t = await getServerDictionary();
  const s = t.medicineImport;
  const [role, membership, branches] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
    listBranches(),
  ]);
  const allowed =
    membership !== null &&
    role !== null &&
    role !== "staff" &&
    (await canPerformForOrg(
      membership.organization_id,
      role,
      "medicines.manage",
    )) &&
    (await canPerformForOrg(
      membership.organization_id,
      role,
      "inventory.manage",
    ));

  return (
    <div className="min-w-0">
      <PageHeader
        title={s.title}
        description={s.description}
        actions={
          <Button asChild variant="secondary">
            <Link href="/medicines">
              <ArrowLeft className="size-4" aria-hidden="true" />
              {s.backToMedicines}
            </Link>
          </Button>
        }
      />
      {allowed ? (
        <MedicineImport branchName={branches[0]?.name ?? ""} />
      ) : (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {s.errors.forbidden}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
