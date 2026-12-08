"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { AddStockButton } from "@/components/medicines/add-stock-button";
import {
  addCatalogMedicineFormAction,
  searchCatalogAction,
} from "@/lib/server/catalog-actions";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

type CatalogSystem = MedicineCatalogRow["system"];
type CatalogResult = MedicineCatalogRow & { added: boolean };

const SYSTEMS: CatalogSystem[] = [
  "allopathic",
  "ayurvedic",
  "herbal",
  "homeopathic_biochemic",
  "unani",
];

/**
 * Catalog live search (2026-12-01): results appear below the box as
 * the user types — no Enter key, no page refresh. The box waits
 * 150 ms after the last keystroke, then asks the server (smart
 * search, migration 0028/0029: every word must appear somewhere across
 * brand / generic / strength / dosage form / manufacturer, so
 * "napa 500" finds Napa 500 mg; results are ranked best-match first,
 * so "napa" shows Napa before Anapain or Bonapart). The system pills
 * filter the same live results instead of reloading the page.
 */
export function CatalogLiveSearch({
  initialQuery,
  initialSystem,
  initialResults,
  canManage,
  canAddStock,
}: {
  initialQuery: string;
  initialSystem: CatalogSystem | undefined;
  initialResults: CatalogResult[];
  canManage: boolean;
  /** The Owner's Inventory switch for this role: only then does the
   * one-tap Add to stock show beside a row. */
  canAddStock: boolean;
}) {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [system, setSystem] = useState<CatalogSystem | undefined>(
    initialSystem,
  );
  const [results, setResults] = useState<CatalogResult[]>(initialResults);
  const [isSearching, setIsSearching] = useState(false);
  const lastSearched = useRef(
    `${initialQuery.trim()}|${initialSystem ?? ""}`,
  );
  const requestId = useRef(0);

  useEffect(() => {
    const key = `${query.trim()}|${system ?? ""}`;
    if (key === lastSearched.current) return;
    if (query.trim() === "") return;
    // A repeated search answers at once from the client cache —
    // no debounce wait, no server round trip.
    const cacheKey = searchCacheKey("catalog", key);
    const cached = getCachedSearch<CatalogResult[]>(cacheKey);
    if (cached) {
      // requestAnimationFrame: the repo lint forbids setState
      // synchronously inside an effect; one frame is invisible.
      const frame = requestAnimationFrame(() => {
        lastSearched.current = key;
        setResults(cached);
      });
      return () => cancelAnimationFrame(frame);
    }
    const handle = setTimeout(() => {
      const id = ++requestId.current;
      setIsSearching(true);
      searchCatalogAction(query.trim(), system)
        .then((rows) => {
          // A slower earlier request must not overwrite newer results.
          if (id !== requestId.current) return;
          lastSearched.current = key;
          setCachedSearch(cacheKey, rows);
          setResults(rows);
        })
        .finally(() => {
          if (id === requestId.current) setIsSearching(false);
        });
    }, 150);
    return () => clearTimeout(handle);
  }, [query, system]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim() === "") {
      // Clearing the box clears the list at once (from the input
      // handler — never synchronously from the effect above).
      setResults([]);
      lastSearched.current = `|${system ?? ""}`;
    }
  };

  const systemLabel = (s: CatalogSystem): string =>
    s === "allopathic"
      ? t.catalog.systemAllopathic
      : s === "ayurvedic"
        ? t.catalog.systemAyurvedic
        : s === "herbal"
          ? t.catalog.systemHerbal
          : s === "homeopathic_biochemic"
            ? t.catalog.systemHomeopathic
            : t.catalog.systemUnani;

  const formatUseFor = (useFor: string | null): string =>
    useFor === "Human"
      ? t.catalog.human
      : useFor === "Animal"
        ? t.catalog.animal
        : "—";

  const pillClass = (active: boolean) =>
    active
      ? "rounded-full border border-brand-800 bg-gradient-to-b from-brand-600 to-brand-800 px-3 py-1 text-sm font-medium text-white shadow-md shadow-brand-900/25"
      : "rounded-full border border-brand-200 bg-white px-3 py-1 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950";

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <Input
          type="search"
          value={query}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder={t.catalog.searchPlaceholder}
          aria-label={t.catalog.searchPlaceholder}
        />
        {isSearching ? (
          <span className="shrink-0 self-center text-sm text-muted-foreground">
            {t.common.searching}
          </span>
        ) : null}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">
          {t.catalog.filterBySystem}
        </span>
        <button
          type="button"
          onClick={() => setSystem(undefined)}
          className={pillClass(system === undefined)}
        >
          {t.catalog.all}
        </button>
        {SYSTEMS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSystem(s)}
            className={pillClass(system === s)}
          >
            {systemLabel(s)}
          </button>
        ))}
      </div>

      {query.trim() === "" ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.catalog.searchHint}
          </CardContent>
        </Card>
      ) : results.length === 0 && !isSearching ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.catalog.noResults}
          </CardContent>
        </Card>
      ) : results.length === 0 ? null : (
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
                    {t.inventory.manufacturer}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.catalog.useFor}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.catalog.retailPrice}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    <span className="sr-only">{t.catalog.add}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((entry) => (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/catalog/${entry.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {entry.brand_name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {systemLabel(entry.system)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{entry.generic_name ?? "—"}</td>
                    <td className="px-4 py-3">{entry.strength ?? "—"}</td>
                    <td className="px-4 py-3">{entry.dosage_form ?? "—"}</td>
                    <td className="px-4 py-3">{entry.manufacturer ?? "—"}</td>
                    <td className="px-4 py-3">{formatUseFor(entry.use_for)}</td>
                    <td className="px-4 py-3">
                      {entry.retail_price === null
                        ? "—"
                        : formatBDT(entry.retail_price)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {entry.added ? (
                          <Badge variant="secondary">{t.catalog.added}</Badge>
                        ) : canManage ? (
                          <form
                            action={addCatalogMedicineFormAction.bind(
                              null,
                              entry.id,
                            )}
                          >
                            <Button type="submit" size="sm">
                              <Plus className="size-4" aria-hidden="true" />{" "}
                              {t.catalog.add}
                            </Button>
                          </form>
                        ) : null}
                        <AddStockButton
                          entry={entry}
                          canAddStock={canAddStock}
                          onAdded={() =>
                            setResults((prev) =>
                              prev.map((row) =>
                                row.id === entry.id
                                  ? { ...row, added: true }
                                  : row,
                              ),
                            )
                          }
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
