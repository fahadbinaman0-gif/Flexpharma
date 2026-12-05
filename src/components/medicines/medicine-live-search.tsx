"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DemoBox } from "@/components/inventory/demo-box";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineMatchesQuery, medicineSearchRank } from "@/lib/search";
import type { MedicineRow } from "@/lib/supabase/database.types";

/**
 * Medicines list with live search (2026-12-01): the pharmacy's own
 * medicines are already loaded with the page, so typing filters the
 * list instantly in the browser — no Enter, no page refresh. Matching
 * is the smart kind (see src/lib/search.ts): "napa 500" finds Napa
 * 500 mg because every word is looked for across brand, generic,
 * strength, dosage form, manufacturer and barcode.
 */
export function MedicineLiveSearch({
  initialMedicines,
  initialQuery,
  demoCount,
  canManage,
}: {
  initialMedicines: MedicineRow[];
  initialQuery: string;
  demoCount: number;
  canManage: boolean;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const filtered = useMemo(() => {
    const q = query.trim();
    if (q === "") return initialMedicines;
    // Best match first (exact brand, then brand starting with the
    // query, ...), then alphabetical — so "napa" shows Napa before
    // Anapain or Bonapart. See medicineSearchRank in src/lib/search.ts.
    return initialMedicines
      .filter((medicine) =>
        medicineMatchesQuery(
          [
            medicine.brand_name,
            medicine.generic_name,
            medicine.strength,
            medicine.dosage_form,
            medicine.manufacturer,
            medicine.barcode,
          ],
          q,
        ),
      )
      .sort((a, b) => {
        const rank =
          medicineSearchRank(a.brand_name, a.generic_name, q) -
          medicineSearchRank(b.brand_name, b.generic_name, q);
        return rank !== 0
          ? rank
          : a.brand_name.localeCompare(b.brand_name);
      });
  }, [initialMedicines, query]);

  return (
    <div>
      <div className="mb-4">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.inventory.searchPlaceholder}
          aria-label={t.inventory.searchPlaceholder}
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {query.trim() === ""
              ? t.inventory.noMedicines
              : t.inventory.noSearchResults}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.brandName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.genericName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.strength}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.dosageForm}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.barcode}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((medicine) => (
                  <tr key={medicine.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/${medicine.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {medicine.brand_name}
                      </Link>
                      {medicine.data_source === "demo" ? (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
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

      {canManage ? <DemoBox demoCount={demoCount} /> : null}
    </div>
  );
}
