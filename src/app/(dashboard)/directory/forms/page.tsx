import { DirectoryListRow } from "@/components/directory/catalog-medicine-row";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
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
          <BackLink
            href="/directory"
            label={t.directory.backToDirectory}
            className="mb-0"
          />
        }
      />

      {forms.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noForms}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {forms.map((row) => {
              const FormIcon = dosageFormIcon(row.dosage_form);
              return (
              <li key={row.dosage_form}>
                <DirectoryListRow
                  href={`/directory/brands?form=${encodeURIComponent(row.dosage_form)}`}
                  icon={<FormIcon className="size-5" aria-hidden="true" />}
                  title={row.dosage_form}
                  value={t.directory.medicineCount.replace(
                    "{count}",
                    row.medicines.toLocaleString("en-US"),
                  )}
                />
              </li>
              );
            })}
          </ul>
        </Card>
      )}

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
