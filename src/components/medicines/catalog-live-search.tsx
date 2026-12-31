"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { CatalogMedicineRow } from "@/components/directory/catalog-medicine-row";
import {
  PREMIUM_CARD,
  PREMIUM_SEARCH,
} from "@/components/inventory/premium-styles";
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
  const { t, locale } = useLanguage();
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
      ? "shrink-0 touch-manipulation whitespace-nowrap rounded-full bg-gradient-to-r from-[#0b5578] to-[#0d7a6e] px-3.5 py-2 text-sm font-semibold text-white shadow-[0_10px_20px_-10px_rgb(6_40_61/0.7)]"
      : "shrink-0 touch-manipulation whitespace-nowrap rounded-full border border-brand-200 bg-white px-3.5 py-2 text-sm font-medium text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:border-white/10 dark:bg-slate-900 dark:text-slate-100";

  return (
    <div>
      <div className="relative mb-3 min-w-0">
        <span className="pointer-events-none absolute left-2 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d9488] to-[#0b5578] text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7)]">
          <Search className="size-4" aria-hidden="true" />
        </span>
        <Input
          type="search"
          value={query}
          onChange={(event) => handleQueryChange(event.target.value)}
          placeholder={t.catalog.searchPlaceholder}
          aria-label={t.catalog.searchPlaceholder}
          className={PREMIUM_SEARCH}
        />
        {isSearching ? (
          <Loader2
            className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-label={t.common.searching}
          />
        ) : query ? (
          <button
            type="button"
            onClick={() => handleQueryChange("")}
            aria-label={t.inventory.clearSearch}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="-mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
        <span className="shrink-0 text-sm text-muted-foreground">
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
        <Card className={PREMIUM_CARD}>
          <CardContent className="px-4 py-5 text-sm leading-relaxed text-muted-foreground">
            {t.catalog.searchHint}
          </CardContent>
        </Card>
      ) : results.length === 0 && !isSearching ? (
        <Card className={PREMIUM_CARD}>
          <CardContent className="px-4 py-5 text-sm leading-relaxed text-muted-foreground">
            {t.catalog.noResults}
          </CardContent>
        </Card>
      ) : results.length === 0 ? null : (
        <Card className={PREMIUM_CARD}>
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {results.map((entry) => (
              <li key={entry.id}>
                <CatalogMedicineRow
                  href={`/medicines/catalog/${entry.id}`}
                  brandName={entry.brand_name}
                  strength={entry.strength}
                  genericName={entry.generic_name}
                  manufacturer={entry.manufacturer}
                  dosageForm={entry.dosage_form}
                  retailPrice={entry.retail_price}
                  locale={locale}
                  meta={`${systemLabel(entry.system)} · ${formatUseFor(entry.use_for)}`}
                  actions={
                    <>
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
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
