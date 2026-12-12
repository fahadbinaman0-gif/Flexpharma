"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardPlus,
  LayoutGrid,
  Loader2,
  Pill,
  Receipt,
  Search,
  Truck,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatDateBD } from "@/lib/dates";
import { formatBDT } from "@/lib/money";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";
import {
  GLOBAL_SEARCH_MIN_CHARS,
  flattenGlobalSearchGroups,
  groupGlobalSearchResults,
  moveGlobalSearchSelection,
  searchGlobalPages,
  type GlobalSearchGroup,
  type GlobalSearchGroupId,
  type GlobalSearchItem,
} from "@/lib/global-search";
import { searchGlobalAction } from "@/lib/server/global-search-actions";
import { cn } from "@/lib/utils";
import type { Permission } from "@/lib/server/permissions";

const GROUP_ICONS: Record<GlobalSearchGroupId, LucideIcon> = {
  pages: LayoutGrid,
  medicines: Pill,
  customers: UserRound,
  sales: Receipt,
  suppliers: Truck,
  prescriptions: ClipboardPlus,
};

/**
 * Global search / command palette (2026-12-11, from the owner's
 * PharmaTrack screenshots). A search button in the header (icon +
 * label on desktop, icon on phones) and Ctrl+K / Cmd+K open one
 * box that searches pages, medicines, customers, sales/invoices,
 * suppliers and prescriptions, grouped with headings. "/" keeps
 * focusing the POS search on the POS page — the palette shortcut
 * is Ctrl+K only, so the two never fight.
 *
 * Pages are matched in the browser from the nav definition (both
 * language labels); data groups come from searchGlobalAction,
 * which only queries the groups the caller's module switch allows.
 * Typing is debounced and repeated queries answer from the shared
 * client search cache (the permission set is part of the cache
 * key, so a switch change never serves a stale group).
 */
export function GlobalSearch({
  allowedPermissions,
}: {
  allowedPermissions?: Permission[];
}) {
  const { t, locale } = useLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dataGroups, setDataGroups] = useState<GlobalSearchGroup[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);
  const lastSearched = useRef("");

  const trimmed = query.trim();
  const groups = useMemo(
    () =>
      groupGlobalSearchResults(
        searchGlobalPages(trimmed, allowedPermissions, locale),
        trimmed.length >= GLOBAL_SEARCH_MIN_CHARS ? dataGroups : [],
      ),
    [trimmed, allowedPermissions, locale, dataGroups],
  );
  const flat = useMemo(() => flattenGlobalSearchGroups(groups), [groups]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setDataGroups([]);
    setActiveIndex(-1);
    setIsSearching(false);
    lastSearched.current = "";
    requestId.current += 1;
  };

  const choose = (item: GlobalSearchItem) => {
    close();
    router.push(item.href);
  };

  // Ctrl+K / Cmd+K opens (and closes) the palette from anywhere in
  // the dashboard. "/" is left alone — POS owns it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Keep the highlighted row visible while arrowing through.
  useEffect(() => {
    if (activeIndex < 0) return;
    listRef.current
      ?.querySelector(`[data-global-search-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  useEffect(() => {
    if (!open || trimmed.length < GLOBAL_SEARCH_MIN_CHARS) return;
    if (trimmed === lastSearched.current) return;
    const scope = `global:${(allowedPermissions ?? []).join(",")}`;
    const cacheKey = searchCacheKey(scope, trimmed);
    const cached = getCachedSearch<GlobalSearchGroup[]>(cacheKey);
    if (cached) {
      // requestAnimationFrame: the repo lint forbids setState
      // synchronously inside an effect; one frame is invisible.
      const frame = requestAnimationFrame(() => {
        lastSearched.current = trimmed;
        setDataGroups(cached);
        setActiveIndex(-1);
      });
      return () => cancelAnimationFrame(frame);
    }
    const handle = setTimeout(() => {
      const id = ++requestId.current;
      setIsSearching(true);
      searchGlobalAction(trimmed)
        .then((results) => {
          if (id !== requestId.current) return;
          lastSearched.current = trimmed;
          setCachedSearch(cacheKey, results);
          setDataGroups(results);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (id !== requestId.current) return;
          setDataGroups([]);
        })
        .finally(() => {
          if (id === requestId.current) setIsSearching(false);
        });
    }, 200);
    return () => clearTimeout(handle);
  }, [open, trimmed, allowedPermissions]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setActiveIndex(-1);
    if (value.trim().length < GLOBAL_SEARCH_MIN_CHARS) {
      // Too short for the server groups: clear them at once (from
      // the input handler — never synchronously from the effect).
      setDataGroups([]);
      lastSearched.current = "";
    }
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        moveGlobalSearchSelection(
          current,
          event.key === "ArrowDown" ? 1 : -1,
          flat.length,
        ),
      );
    } else if (event.key === "Enter") {
      const item = flat[activeIndex] ?? flat[0];
      if (item) {
        event.preventDefault();
        choose(item);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  const stockLabel = (item: GlobalSearchItem): string | null => {
    if (item.stockQty === undefined) return null;
    if (item.stockQty <= 0) return t.globalSearch.outOfStock;
    if (item.minStock !== undefined && item.stockQty <= item.minStock) {
      return t.globalSearch.lowStock.replace("{n}", String(item.stockQty));
    }
    return t.globalSearch.inStock.replace("{n}", String(item.stockQty));
  };

  const detailLine = (item: GlobalSearchItem): string | null => {
    const parts: string[] = [];
    if (item.detail) parts.push(item.detail);
    const stock = stockLabel(item);
    if (stock) parts.push(stock);
    if (item.saleTotal !== undefined) {
      parts.push(formatBDT(item.saleTotal, locale));
    }
    if (item.saleDate) parts.push(formatDateBD(item.saleDate, locale));
    return parts.length > 0 ? parts.join(" · ") : null;
  };

  const showNoResults =
    trimmed.length >= GLOBAL_SEARCH_MIN_CHARS &&
    !isSearching &&
    flat.length === 0;
  const showTypeMore =
    trimmed.length > 0 &&
    trimmed.length < GLOBAL_SEARCH_MIN_CHARS &&
    flat.length === 0;

  let rowIndex = -1;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.common.search}
        className="flex shrink-0 items-center gap-2 rounded-md border px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:px-2.5"
      >
        <Search className="size-4" aria-hidden="true" />
        <span className="hidden md:inline">{t.common.search}</span>
        <kbd className="hidden rounded border bg-muted px-1 text-[10px] font-medium text-muted-foreground lg:inline">
          Ctrl K
        </kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[60] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.common.search}
        >
          <button
            type="button"
            aria-label={t.globalSearch.close}
            onClick={close}
            className="absolute inset-0 cursor-default bg-black/40"
          />
          <div className="absolute inset-x-2 top-2 flex max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-2xl border bg-background shadow-lg sm:inset-x-0 sm:top-[10vh] sm:mx-auto sm:max-h-[70vh] sm:w-full sm:max-w-xl">
            <div className="flex items-center gap-2 border-b px-3 py-2.5">
              <Search
                className="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder={t.globalSearch.placeholder}
                aria-label={t.globalSearch.placeholder}
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              />
              {isSearching ? (
                <Loader2
                  className="size-4 shrink-0 animate-spin text-muted-foreground"
                  aria-hidden="true"
                />
              ) : null}
              <button
                type="button"
                onClick={close}
                aria-label={t.globalSearch.close}
                className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div ref={listRef} className="min-w-0 flex-1 overflow-y-auto p-2">
              {isSearching && flat.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  {t.common.searching}
                </p>
              ) : showNoResults ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  {t.globalSearch.noResults.replace("{query}", trimmed)}
                </p>
              ) : showTypeMore ? (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  {t.globalSearch.typeMore}
                </p>
              ) : (
                groups.map((group) => {
                  const Icon = GROUP_ICONS[group.id];
                  return (
                    <div key={group.id} className="mb-1">
                      <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t.globalSearch[group.id]}
                      </p>
                      {group.items.map((item) => {
                        rowIndex += 1;
                        const index = rowIndex;
                        const detail = detailLine(item);
                        return (
                          <button
                            key={`${group.id}-${item.id}`}
                            type="button"
                            data-global-search-index={index}
                            onClick={() => choose(item)}
                            onMouseEnter={() => setActiveIndex(index)}
                            className={cn(
                              "flex w-full min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left",
                              index === activeIndex
                                ? "bg-muted"
                                : "hover:bg-muted/60",
                            )}
                          >
                            <Icon
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">
                                {item.title}
                              </span>
                              {detail ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                  {detail}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden items-center gap-4 border-t px-3 py-2 text-xs text-muted-foreground sm:flex">
              <span>{t.globalSearch.hintNavigate}</span>
              <span>{t.globalSearch.hintOpen}</span>
              <span>{t.globalSearch.hintClose}</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
