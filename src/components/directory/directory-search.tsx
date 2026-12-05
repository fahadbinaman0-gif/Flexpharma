"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { searchDirectorySuggestionsAction } from "@/lib/server/directory-actions";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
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
  const { t } = useLanguage();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<MedicineCatalogRow[]>([]);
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
    const handle = setTimeout(() => {
      const id = ++requestId.current;
      setIsSearching(true);
      searchDirectorySuggestionsAction(key)
        .then((rows) => {
          if (id !== requestId.current) return;
          lastSearched.current = key;
          setSuggestions(rows);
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

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestions.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) =>
        i <= 0 ? suggestions.length - 1 : i - 1,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        router.push(
          `/medicines/catalog/${suggestions[activeIndex].id}`,
        );
      } else {
        goToBrands();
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
              if (suggestions.length > 0) setOpen(true);
            }}
            placeholder={t.directory.searchPlaceholder}
            aria-label={t.directory.searchPlaceholder}
            aria-expanded={open}
            role="combobox"
            className="pl-9"
          />
        </div>
        {isSearching ? (
          <span className="shrink-0 self-center text-sm text-muted-foreground">
            {t.common.searching}
          </span>
        ) : null}
      </div>

      {open && query.trim() !== "" ? (
        <Card className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden">
          {suggestions.length === 0 && !isSearching ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">
              {t.directory.noSuggestions}
            </p>
          ) : (
            <ul role="listbox" aria-label={t.directory.searchPlaceholder}>
              {suggestions.map((entry, index) => {
                const Icon = dosageFormIcon(entry.dosage_form);
                return (
                  <li key={entry.id}>
                    <Link
                      href={`/medicines/catalog/${entry.id}`}
                      onClick={() => setOpen(false)}
                      onMouseEnter={() => setActiveIndex(index)}
                      aria-selected={index === activeIndex}
                      className={`flex items-center gap-3 px-4 py-2.5 text-sm ${
                        index === activeIndex ? "bg-muted/70" : ""
                      }`}
                    >
                      <Icon
                        className="size-5 shrink-0 text-brand-700"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {medicineDisplayName(
                            entry.brand_name,
                            entry.strength,
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {entry.generic_name ?? "—"}
                          {entry.manufacturer
                            ? ` · ${entry.manufacturer}`
                            : ""}
                          {entry.dosage_form
                            ? ` · ${entry.dosage_form}`
                            : ""}
                        </span>
                      </span>
                      {entry.retail_price !== null ? (
                        <span className="shrink-0 text-xs font-medium">
                          {formatBDT(entry.retail_price)}
                        </span>
                      ) : null}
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
