import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listDirectoryForms } from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Dosage forms (MedEx "Dosage Forms"): every form in the DGDA
 * registry with how many medicines come in it, most common first.
 * A row opens the brands list filtered to that form.
 */
export default async function DirectoryFormsPage() {
  const forms = await listDirectoryForms();
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.directory.forms}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/directory">{t.directory.backToDirectory}</Link>
          </Button>
        }
      />

      {forms.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noForms}
          </p>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.dosageForm}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.catalog.totalMedicines}
                  </th>
                </tr>
              </thead>
              <tbody>
                {forms.map((row) => (
                  <tr key={row.dosage_form} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/directory/brands?form=${encodeURIComponent(row.dosage_form)}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {row.dosage_form}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {t.directory.medicineCount.replace(
                        "{count}",
                        row.medicines.toLocaleString("en-US"),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
