import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import {
  countDemoMedicines,
  listMedicines,
} from "@/lib/server/inventory";
import {
  removeDemoDataFormAction,
  seedDemoDataFormAction,
} from "@/lib/server/inventory-actions";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";

/**
 * Medicines list (Phase 3) — the pharmacy's own catalogue.
 * Search by name or barcode, add / edit / view. Staff can view;
 * only Owner / Manager can add or load demo data (enforced by the
 * server actions as well as by hiding the buttons here).
 */
export default async function MedicinesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const q = params.q ?? "";
  const medicines = await listMedicines(q);
  const demoCount = await countDemoMedicines();
  const role = await getCurrentRole();
  const canManage = canPerform(role, "medicines.manage");

  return (
    <div>
      <PageHeader
        title="Medicines"
        description="Your pharmacy's medicine catalogue. Data is entered by the pharmacy — never invented."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/medicines/new">
                <Plus className="size-4" aria-hidden="true" /> Add medicine
              </Link>
            </Button>
          ) : undefined
        }
      />

      <form method="get" className="mb-4 flex gap-2">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search by name or barcode…"
          aria-label="Search medicines"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {medicines.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No medicines yet. Add your first medicine, or load the demo data
            below to see how it works.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Brand
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Generic
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Strength
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Form
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Barcode
                  </th>
                </tr>
              </thead>
              <tbody>
                {medicines.map((medicine) => (
                  <tr key={medicine.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/${medicine.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {medicine.brand_name}
                      </Link>
                      {medicine.data_source === "demo" ? (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                          DEMO
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{medicine.generic_name ?? "—"}</td>
                    <td className="px-4 py-3">{medicine.strength ?? "—"}</td>
                    <td className="px-4 py-3">{medicine.dosage_form ?? "—"}</td>
                    <td className="px-4 py-3">{medicine.barcode ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {canManage ? (
        <div className="mt-6 rounded-md border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Demo data is clearly marked DEMO and is only for trying the
            screens. Remove it before entering real stock.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {demoCount === 0 ? (
              <form action={seedDemoDataFormAction}>
                <Button type="submit" variant="secondary">
                  Load demo data
                </Button>
              </form>
            ) : (
              <form action={removeDemoDataFormAction}>
                <Button type="submit" variant="secondary">
                  Remove demo data ({demoCount} medicines)
                </Button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
