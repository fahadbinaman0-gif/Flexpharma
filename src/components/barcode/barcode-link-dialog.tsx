"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CircleAlert, Link2, Plus, Search } from "lucide-react";
import { BarcodeScanIcon as ScanBarcode } from "@/components/sales/scan-icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  pickCatalogLinkRows,
  searchBarcodeLinkCandidates,
  type BarcodeLinkCandidate,
  type CatalogLinkRow,
} from "@/lib/barcode-link";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import { shortCompanyName } from "@/lib/medicine-labels";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";
import { useOnlineStatus } from "@/lib/offline/sync";
import { searchCatalogAction } from "@/lib/server/catalog-actions";
import {
  linkBarcodeFromCatalogAction,
  linkBarcodeToMedicineAction,
} from "@/lib/server/inventory-actions";
import type { MedicineRow } from "@/lib/supabase/database.types";
import type { SellableMedicine } from "@/lib/server/sales";

/**
 * "Barcode not linked yet" dialog (owner's phone test,
 * 2026-12-12): a POS scan read the box fine, but no medicine had
 * that barcode saved, and the old error toast was a dead end.
 * Now the counter searches by name and links the barcode to the
 * right medicine — a stocked one goes straight into the cart, a
 * zero-stock one keeps the barcode for when stock arrives. When
 * the medicine is not in the pharmacy at all yet (the same day's
 * second phone test: "Alarid" matched nothing), DGDA catalogue
 * matches appear below the pharmacy's own: picking one copies it
 * in with the barcode saved, then Add stock opens. "Add
 * medicine" still opens the normal add flow with the barcode
 * already filled in, for boxes the catalogue does not know.
 *
 * Linking is a medicines.manage action: roles the Owner's switch
 * leaves out (POS-only staff) see a plain ask-the-owner message
 * instead of buttons that would fail, and the server action
 * enforces the same rule. Offline the barcode cannot be saved,
 * so the dialog says that instead of pretending. Renders beside
 * the sale form, never inside it.
 */
export function BarcodeLinkDialog({
  code,
  sellable,
  outOfStock,
  canManageMedicines,
  onClose,
  onLinked,
  onLinkedNoStock,
}: {
  code: string;
  sellable: SellableMedicine[];
  outOfStock: MedicineRow[];
  /** The Owner's Medicines switch for this role. */
  canManageMedicines: boolean;
  onClose: () => void;
  /** Linked to a stocked medicine: add it to the cart. */
  onLinked: (entry: SellableMedicine) => void;
  /**
   * Linked to a medicine with no stock yet: barcode saved, Add
   * stock opens next. retailPrice is the catalogue reference
   * price when the medicine came from the catalogue.
   */
  onLinkedNoStock: (
    medicine: MedicineRow,
    retailPrice?: number | null,
  ) => void;
}) {
  const { t } = useLanguage();
  const online = useOnlineStatus();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [catalogRows, setCatalogRows] = useState<CatalogLinkRow[]>([]);
  const [catalogSearching, setCatalogSearching] = useState(false);
  const catalogRequestId = useRef(0);
  const [, startTransition] = useTransition();

  const candidates = useMemo(
    () => searchBarcodeLinkCandidates(sellable, outOfStock, code, query),
    [sellable, outOfStock, code, query],
  );

  // Catalogue matches for the same typed name, debounced like the
  // catalogue page's live search and sharing its client cache, so
  // a name searched there answers here at once.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    const cacheKey = searchCacheKey("catalog", `${term}|`);
    const cached = getCachedSearch<CatalogLinkRow[]>(cacheKey);
    if (cached) {
      // Invalidate any slower in-flight search for an earlier
      // term so it cannot overwrite these fresher results.
      catalogRequestId.current += 1;
      const frame = requestAnimationFrame(() => {
        setCatalogRows(pickCatalogLinkRows(cached));
        setCatalogSearching(false);
      });
      return () => cancelAnimationFrame(frame);
    }
    const handle = setTimeout(() => {
      const id = ++catalogRequestId.current;
      setCatalogSearching(true);
      searchCatalogAction(term)
        .then((rows) => {
          if (id !== catalogRequestId.current) return;
          setCachedSearch(cacheKey, rows);
          setCatalogRows(pickCatalogLinkRows(rows));
        })
        .catch(() => {
          if (id === catalogRequestId.current) setCatalogRows([]);
        })
        .finally(() => {
          if (id === catalogRequestId.current) setCatalogSearching(false);
        });
    }, 200);
    return () => clearTimeout(handle);
  }, [query]);

  function handleQueryChange(value: string) {
    setQuery(value);
    if (value.trim().length < 2) {
      // Too short to search the catalogue: clear its section at
      // once (from the input handler, never synchronously from
      // the effect) and drop any in-flight answer.
      catalogRequestId.current += 1;
      setCatalogRows([]);
      setCatalogSearching(false);
    }
  }

  function link(candidate: BarcodeLinkCandidate) {
    setError(null);
    setPendingId(candidate.medicine.id);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("medicineId", candidate.medicine.id);
        formData.set("barcode", code);
        const result = await linkBarcodeToMedicineAction(formData);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (candidate.availableQty > 0) {
          const entry = sellable.find(
            (row) => row.medicine.id === candidate.medicine.id,
          );
          if (entry) {
            onLinked(entry);
            return;
          }
        }
        onLinkedNoStock({ ...candidate.medicine, barcode: code });
      } catch {
        setError(t.barcode.linkFailed);
      } finally {
        setPendingId(null);
      }
    });
  }

  function linkFromCatalog(row: CatalogLinkRow) {
    setError(null);
    setPendingId(`catalog:${row.id}`);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("catalogId", row.id);
        formData.set("barcode", code);
        const result = await linkBarcodeFromCatalogAction(formData);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        // The catalogue row may already be in the pharmacy with
        // stock (the server reuses it): then it sells right away,
        // exactly like linking a stocked medicine above.
        const entry = sellable.find(
          (sellableRow) => sellableRow.medicine.id === result.medicine.id,
        );
        if (entry) {
          onLinked(entry);
          return;
        }
        onLinkedNoStock(
          { ...result.medicine, barcode: code },
          result.retailPrice,
        );
      } catch {
        setError(t.barcode.linkFailed);
      } finally {
        setPendingId(null);
      }
    });
  }

  const b = t.barcode;
  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={b.linkTitle.replace("{code}", code)}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50"
      />
      <div className="absolute inset-x-4 top-[6vh] mx-auto flex max-h-[88vh] max-w-lg flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex min-w-0 items-start gap-2 text-base font-semibold">
            <ScanBarcode
              className="mt-0.5 size-5 shrink-0 text-brand-700"
              aria-hidden="true"
            />
            <span className="break-words">
              {b.linkTitle.replace("{code}", code)}
            </span>
          </h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
          >
            {t.common.cancel}
          </Button>
        </div>
        <div className="min-h-0 space-y-3 overflow-y-auto px-4 py-4">
          {!canManageMedicines ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {b.linkNoPermission}
            </p>
          ) : !online ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {b.linkOffline}
            </p>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {b.linkHint}
              </p>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder={b.linkSearchPlaceholder}
                  className="pl-9"
                  autoComplete="off"
                  autoFocus
                />
              </div>
              {error ? (
                <div
                  role="alert"
                  className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
                >
                  <CircleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <p>{error}</p>
                </div>
              ) : null}
              {query.trim() === "" ? (
                <p className="text-sm text-muted-foreground">
                  {b.linkSearchHint}
                </p>
              ) : (
                <>
                  {candidates.length > 0 ? (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {b.linkYourMedicines}
                      </h3>
                      <ul className="divide-y rounded-xl border">
                  {candidates.map((candidate) => {
                    const medicine = candidate.medicine;
                    const detail = [
                      medicine.generic_name,
                      medicine.dosage_form,
                      shortCompanyName(medicine.manufacturer),
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <li
                        key={medicine.id}
                        className="flex items-center gap-3 px-3 py-2.5"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">
                              {medicineDisplayName(
                                medicine.brand_name,
                                medicine.strength,
                              )}
                            </span>
                            {candidate.availableQty > 0 ? (
                              <Badge variant="secondary">
                                {t.pos.inStock.replace(
                                  "{n}",
                                  String(candidate.availableQty),
                                )}
                              </Badge>
                            ) : (
                              <Badge variant="outline">
                                {t.pos.outOfStock}
                              </Badge>
                            )}
                          </span>
                          {detail ? (
                            <span className="block truncate text-xs text-muted-foreground">
                              {detail}
                            </span>
                          ) : null}
                          {candidate.hasDifferentBarcode ? (
                            <span className="block text-xs text-amber-700 dark:text-amber-400">
                              {b.linkHasBarcode.replace(
                                "{saved}",
                                medicine.barcode ?? "",
                              )}
                            </span>
                          ) : null}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          className="shrink-0"
                          disabled={pendingId !== null}
                          onClick={() => link(candidate)}
                        >
                          <Link2 aria-hidden="true" />
                          {pendingId === medicine.id
                            ? t.common.saving
                            : b.saveBarcode}
                        </Button>
                      </li>
                    );
                  })}
                      </ul>
                    </div>
                  ) : null}
                  {catalogRows.length > 0 ? (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {b.linkCatalogHeading}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {b.linkCatalogHint}
                      </p>
                      <ul className="divide-y rounded-xl border">
                        {catalogRows.map((row) => {
                          const detail = [
                            row.generic_name,
                            row.dosage_form,
                            shortCompanyName(row.manufacturer),
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <li
                              key={row.id}
                              className="flex items-center gap-3 px-3 py-2.5"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">
                                    {medicineDisplayName(
                                      row.brand_name,
                                      row.strength,
                                    )}
                                  </span>
                                  {row.added ? (
                                    <Badge variant="secondary">
                                      {t.catalog.added}
                                    </Badge>
                                  ) : null}
                                  {row.retail_price !== null ? (
                                    <span className="text-xs text-muted-foreground">
                                      {formatBDT(row.retail_price)}
                                    </span>
                                  ) : null}
                                </span>
                                {detail ? (
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {detail}
                                  </span>
                                ) : null}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="shrink-0 border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800"
                                disabled={pendingId !== null}
                                onClick={() => linkFromCatalog(row)}
                              >
                                <Plus aria-hidden="true" />
                                {pendingId === `catalog:${row.id}`
                                  ? t.common.saving
                                  : b.linkAddFromCatalog}
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : catalogSearching ? (
                    <p className="text-sm text-muted-foreground">
                      {t.common.searching}
                    </p>
                  ) : candidates.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {b.linkNoResults}
                    </p>
                  ) : null}
                </>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <span className="text-sm text-muted-foreground">
                  {b.linkAddNewHint}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800"
                  asChild
                >
                  <Link
                    href={`/medicines/new?barcode=${encodeURIComponent(code)}`}
                  >
                    <Plus aria-hidden="true" />
                    {t.inventory.addMedicine}
                  </Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
