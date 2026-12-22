"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, FlaskConical, Loader2, Search, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";
import {
  searchDirectoryGenericsAction,
  searchDirectorySuggestionsAction,
} from "@/lib/server/directory-actions";
import { CatalogMedicineRow } from "@/components/directory/catalog-medicine-row";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

/**
 * Directory live search (MedEx-style): the box waits 150 ms after
 * the last keystroke, then shows the ranked top 8 as a dropdown —
 * dosage-form icon, brand + strength, generic and maker, retail
 * price when the DGDA registry has one. Picking a row opens that
 * medicine's detail page; Enter with plain text opens the brands
 * list for the typed text. Arrow keys move through the rows, Escape
 * closes the dropdown. A slower earlier request never overwrites
 * newer results.
 */
export function DirectorySearch() {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MedicineCatalogRow[]>([]);
  // Generics the typed text maps to (Patient Aid video, 2026-12-08):
  // "cefixime" offers the Cefixime brand list, "napa" the Paracetamol
  // one — a generic name no longer ends at a dead-end brands search.
  const [generics, setGenerics] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const lastSearched = useRef("");
  const requestId = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim() === "") return;
    const key = query.trim();
    if (key === lastSearched.current) return;
    // A repeated search answers at once from the client cache —
    // no debounce wait, no server round trip.
    const cacheKey = searchCacheKey("directory", key);
    const cached = getCachedSearch<{
      rows: MedicineCatalogRow[];
      generics: string[];
    }>(cacheKey);
    if (cached) {
      // requestAnimationFrame: the repo lint forbids setState
      // synchronously inside an effect; one frame is invisible.
      const frame = requestAnimationFrame(() => {
        lastSearched.current = key;
        setSuggestions(cached.rows);
        setGenerics(cached.generics);
        setOpen(true);
        setActiveIndex(-1);
      });
      return () => cancelAnimationFrame(frame);
    }
    const handle = setTimeout(() => {
      const id = ++requestId.current;
      setIsSearching(true);
      Promise.all([
        searchDirectorySuggestionsAction(key),
        searchDirectoryGenericsAction(key),
      ])
        .then(([rows, foundGenerics]) => {
          if (id !== requestId.current) return;
          lastSearched.current = key;
          setCachedSearch(cacheKey, { rows, generics: foundGenerics });
          setSuggestions(rows);
          setGenerics(foundGenerics);
          setOpen(true);
          setActiveIndex(-1);
        })
        .finally(() => {
          if (id === requestId.current) setIsSearching(false);
        });
    }, 150);
    return () => clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (
        boxRef.current &&
        !boxRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim() === "") {
      // Clearing the box clears the dropdown at once (from the
      // input handler — never synchronously from the effect above).
      setSuggestions([]);
      setGenerics([]);
      setOpen(false);
      setActiveIndex(-1);
      lastSearched.current = "";
    }
  };

  const goToBrands = () => {
    const q = query.trim();
    if (q === "") return;
    router.push(`/directory/brands?q=${encodeURIComponent(q)}`);
  };

  const goToGeneric = (generic: string) => {
    router.push(`/directory/generics/${encodeURIComponent(generic)}`);
  };

  // Arrow keys and Enter walk medicines first, then the generic
  // rows below them. Enter with no selection opens the generic
  // page when the typed text is exactly a generic name.
  const totalOptions = suggestions.length + generics.length;

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && totalOptions > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % totalOptions);
    } else if (event.key === "ArrowUp" && totalOptions > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i <= 0 ? totalOptions - 1 : i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && activeIndex >= 0) {
        if (activeIndex < suggestions.length) {
          router.push(
            `/medicines/catalog/${suggestions[activeIndex].id}`,
          );
        } else {
          const generic = generics[activeIndex - suggestions.length];
          if (generic) goToGeneric(generic);
        }
      } else {
        const q = query.trim();
        const exact = generics.find(
          (g) => g.toLowerCase() === q.toLowerCase(),
        );
        if (exact) {
          goToGeneric(exact);
        } else {
          goToBrands();
        }
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => {
              if (suggestions.length > 0 || generics.length > 0)
                setOpen(true);
            }}
            placeholder={t.directory.searchPlaceholder}
            aria-label={t.directory.searchPlaceholder}
            aria-expanded={open}
            role="combobox"
            className="h-11 pl-9 pr-9"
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
      </div>

      {open && query.trim() !== "" ? (
        <Card className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden">
          {suggestions.length === 0 &&
          generics.length === 0 &&
          !isSearching ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">
              {t.directory.noSuggestions}
            </p>
          ) : (
            <ul role="listbox" aria-label={t.directory.searchPlaceholder} className="divide-y">
              {suggestions.map((entry, index) => (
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
                    active={index === activeIndex}
                    ariaSelected={index === activeIndex}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(index)}
                  />
                </li>
              ))}
              {generics.map((generic, gi) => {
                const index = suggestions.length + gi;
                return (
                  <li key={generic}>
                    <Link
                      href={`/directory/generics/${encodeURIComponent(generic)}`}
                      onClick={() => setOpen(false)}
                      onMouseEnter={() => setActiveIndex(index)}
                      aria-selected={index === activeIndex}
                      className={`flex min-h-[56px] items-center gap-2.5 px-3 py-2 text-sm ${
                        index === activeIndex ? "bg-muted/70" : ""
                      }`}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950">
                        <FlaskConical
                          className="size-5"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {generic}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {t.directory.genericAllBrands.replace(
                            "{generic}",
                            generic,
                          )}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
