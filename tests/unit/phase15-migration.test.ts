import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 15 migration + catalog UI: the SQL that
 * creates the catalog table must actually be present, and the code
 * that copies catalog rows into the pharmacy must carry the
 * permission, subscription, plan-limit and duplicate guards. This
 * does NOT prove anything against a live database — that needs the
 * migration run in Supabase, the import script run, and a live test.
 * It only proves the files shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0023_phase15_medicine_catalog.sql",
);
const sql = readFileSync(migrationPath, "utf8");

const catalogServer = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/catalog.ts"),
  "utf8",
);
const catalogActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/catalog-actions.ts"),
  "utf8",
);
const catalogPage = readFileSync(
  path.resolve(
    __dirname,
    "../../src/app/(dashboard)/medicines/catalog/page.tsx",
  ),
  "utf8",
);
const medicinesPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/medicines/page.tsx"),
  "utf8",
);

describe("Phase 15 migration 0023 (static checks only — not a live-DB test)", () => {
  it("creates the global catalog table with RLS and a read-only select policy", () => {
    expect(sql).toContain("create table public.medicine_catalog (");
    expect(sql).toContain(
      "system in ('allopathic', 'ayurvedic', 'herbal', 'homeopathic_biochemic', 'unani')",
    );
    expect(sql).toContain("retail_price numeric(12, 2)");
    expect(sql).toContain(
      "alter table public.medicine_catalog enable row level security;",
    );
    expect(sql).toContain('create policy "catalog_select_authenticated"');
    expect(sql).toContain("for select");
    expect(sql).toContain("to authenticated");
    // No insert / update / delete policy: only the service role
    // (the one-time import script) writes the catalog.
    expect(sql).not.toMatch(
      /create policy "[^"]*" on public\.medicine_catalog\s+for (insert|update|delete)/,
    );
  });

  it("records the BDMedData source and its CC BY 4.0 licence", () => {
    expect(sql).toContain("BDMedData");
    expect(sql).toContain("DGDA");
    expect(sql).toContain("CC BY 4.0");
  });

  it("dedupes on the product identity, not on the source serial", () => {
    expect(sql).toContain("idx_medicine_catalog_unique");
    expect(sql).toContain(
      "(system, brand_name, generic_name, strength, dosage_form, manufacturer)",
    );
  });

  it("searches brand and generic names with a result limit", () => {
    // Smart search (migration 0028): the RPC does the matching now.
    expect(catalogServer).toContain("search_catalog_smart");
    expect(catalogServer).toContain("p_term: term");
    expect(catalogServer).toContain("p_limit: CATALOG_LIMIT");
    expect(catalogServer).toContain("sanitizeCatalogTerm");
  });

  it("the add action gates on permission, subscription, plan limit and duplicate", () => {
    expect(catalogActions).toContain(
      'requirePermission("medicines.manage")',
    );
    expect(catalogActions).toContain("requireUsableSubscription()");
    expect(catalogActions).toContain("checkMedicineLimit()");
    expect(catalogActions).toContain("catalogAlreadyAdded");
    expect(catalogActions).toContain('data_source: "catalog"');
    expect(catalogActions).toContain("last_verified_at");
    expect(catalogActions).toContain("addCatalogMedicineFormAction");
  });

  it("the catalog page shows the reference price and the attribution, and marks added rows", () => {
    expect(catalogPage).toContain("t.catalog.attribution");
    expect(catalogPage).toContain("<CatalogLiveSearch");
    // The results table lives in the live-search component now.
    const liveSearch = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/medicines/catalog-live-search.tsx",
      ),
      "utf8",
    );
    expect(liveSearch).toContain("t.catalog.retailPrice");
    expect(liveSearch).toContain("t.catalog.added");
    expect(liveSearch).toContain("addCatalogMedicineFormAction.bind(");
    expect(liveSearch).toContain("formatBDT(entry.retail_price)");
  });

  it("the medicines page links to the catalog", () => {
    expect(medicinesPage).toContain('href="/medicines/catalog"');
    expect(medicinesPage).toContain("t.catalog.browseCatalog");
  });
});

describe("Catalog display polish (2026-12-01) — migration 0026 + pages", () => {
  const statsSql = readFileSync(
    path.resolve(
      __dirname,
      "../../supabase/migrations/0026_catalog_stats.sql",
    ),
    "utf8",
  );
  const detailPage = readFileSync(
    path.resolve(
      __dirname,
      "../../src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
    ),
    "utf8",
  );

  it("adds a read-only per-system count RPC", () => {
    expect(statsSql).toContain(
      "create or replace function public.catalog_stats()",
    );
    expect(statsSql).toContain("group by m.system");
    expect(statsSql).toContain(
      "grant execute on function public.catalog_stats() to authenticated",
    );
    expect(statsSql).not.toMatch(/insert |update |delete /i);
  });

  it("the catalog page shows stats, system filters and a use-for column", () => {
    expect(catalogPage).toContain("getCatalogStats()");
    expect(catalogPage).toContain("t.catalog.totalMedicines");
    expect(catalogPage).toContain("searchCatalog(q, system)");
    // Filters + results table live in the live-search component now.
    const liveSearch = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/medicines/catalog-live-search.tsx",
      ),
      "utf8",
    );
    expect(liveSearch).toContain("t.catalog.filterBySystem");
    expect(liveSearch).toContain("t.catalog.useFor");
    expect(liveSearch).toContain('href={`/medicines/catalog/${entry.id}`}');
  });

  it("searchCatalog accepts an optional system filter", () => {
    expect(catalogServer).toContain("system?: string");
    // Smart search (migration 0028): the system filter rides along
    // to the RPC instead of a PostgREST .eq().
    expect(catalogServer).toContain("search_catalog_smart");
    expect(catalogServer).toContain("p_system: validSystem");
    expect(catalogServer).toContain("getCatalogStats");
  });

  it("the detail page shows every field and the add action", () => {
    expect(detailPage).toContain("getCatalogEntry(id)");
    expect(detailPage).toContain("t.catalog.sourceRef");
    expect(detailPage).toContain("t.catalog.retailPrice");
    expect(detailPage).toContain("t.catalog.backToCatalog");
    expect(detailPage).toContain("addCatalogMedicineFormAction.bind(null, entry.id)");
  });
});

describe("Smart search (2026-12-01) — migration 0028 + live search", () => {
  const smartSql = readFileSync(
    path.resolve(
      __dirname,
      "../../supabase/migrations/0028_smart_search.sql",
    ),
    "utf8",
  );
  const liveSearch = readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/medicines/catalog-live-search.tsx",
    ),
    "utf8",
  );

  it("the RPC splits the query into words and requires every word somewhere", () => {
    expect(smartSql).toContain("search_catalog_smart");
    expect(smartSql).toContain("regexp_split_to_array");
    expect(smartSql).toContain("norm_search_text(brand_name)");
    expect(smartSql).toContain("norm_search_text(strength)");
    expect(smartSql).toContain("norm_search_text(manufacturer)");
    expect(smartSql).toContain("security definer");
    expect(smartSql).toContain(
      "grant execute on function public.search_catalog_smart(text, text, integer) to authenticated",
    );
    expect(smartSql).toContain(
      "revoke all on function public.search_catalog_smart(text, text, integer) from public",
    );
  });

  it("the catalog search box debounces and renders live results", () => {
    expect(liveSearch).toContain("searchCatalogAction");
    expect(liveSearch).toContain("setTimeout");
    expect(liveSearch).toContain("150");
    expect(liveSearch).toContain("t.common.searching");
    expect(liveSearch).toContain("addCatalogMedicineFormAction.bind(");
  });

  it("the medicines page filters its loaded list instantly in the browser", () => {
    const medicinesLiveSearch = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/medicines/medicine-live-search.tsx",
      ),
      "utf8",
    );
    expect(medicinesLiveSearch).toContain("medicineMatchesQuery");
    expect(medicinesLiveSearch).toContain("useMemo");
    expect(medicinesLiveSearch).toContain("t.inventory.noSearchResults");
  });
});

describe("Search ranking (2026-12-01) — migration 0029", () => {
  const rankingSql = readFileSync(
    path.resolve(
      __dirname,
      "../../supabase/migrations/0029_search_ranking.sql",
    ),
    "utf8",
  );

  it("the RPC orders by relevance: exact brand, then prefix, then word, then contains, then generic", () => {
    expect(rankingSql).toContain("search_catalog_smart");
    expect(rankingSql).toContain("order by case");
    expect(rankingSql).toContain("brand_norm = ");
    expect(rankingSql).toContain("then 0");
    expect(rankingSql).toContain("then 1");
    expect(rankingSql).toContain("then 2");
    expect(rankingSql).toContain("then 3");
    expect(rankingSql).toContain("then 4");
    expect(rankingSql).toContain("else 5 end, brand_name asc");
    // The word-boundary tier escapes LIKE wildcards from the typed query.
    expect(rankingSql).toContain("escape");
    expect(rankingSql).toContain(
      "grant execute on function public.search_catalog_smart(text, text, integer) to authenticated",
    );
  });

  it("the RPC searches stored normalized columns through trigram indexes, not per-row regexps", () => {
    expect(rankingSql).toContain("create extension if not exists pg_trgm");
    expect(rankingSql).toContain(
      "generated always as (norm_search_text(brand_name)) stored",
    );
    expect(rankingSql).toContain(
      "generated always as (norm_search_text(generic_name)) stored",
    );
    expect(rankingSql).toContain("gin_trgm_ops");
    expect(rankingSql).toContain("brand_norm like");
    expect(rankingSql).toContain("generic_norm like");
    // No per-row regexp in the search itself any more.
    expect(rankingSql).not.toContain("norm_search_text(brand_name) like");
  });

  it("the Medicines page sorts its live results by the same rank", () => {
    const medicinesLiveSearch = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/medicines/medicine-live-search.tsx",
      ),
      "utf8",
    );
    expect(medicinesLiveSearch).toContain("medicineSearchRank");
    expect(medicinesLiveSearch).toContain(".sort(");
    expect(medicinesLiveSearch).toContain("localeCompare");
  });
});

describe("Live catalog count (2026-12-02) — migration 0031 + landing page", () => {
  const countSql = readFileSync(
    path.resolve(
      __dirname,
      "../../supabase/migrations/0031_public_catalog_count.sql",
    ),
    "utf8",
  );
  const landingPage = readFileSync(
    path.resolve(__dirname, "../../src/app/(public)/page.tsx"),
    "utf8",
  );
  const dictionary = readFileSync(
    path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
    "utf8",
  );

  it("the RPC counts the catalog and is callable by anonymous visitors", () => {
    expect(countSql).toContain("create or replace function");
    expect(countSql).toContain("public_catalog_count()");
    expect(countSql).toContain("select count(*) from public.medicine_catalog");
    expect(countSql).toContain("security definer");
    expect(countSql).toContain("set search_path = public");
    expect(countSql).toContain("stable");
    // Explicit per-role revokes (Supabase default privileges grant
    // EXECUTE to anon/authenticated/service_role on new functions).
    expect(countSql).toContain(
      "revoke all on function public.public_catalog_count() from public",
    );
    expect(countSql).toContain(
      "revoke all on function public.public_catalog_count() from anon, authenticated, service_role",
    );
    expect(countSql).toContain(
      "grant execute on function public.public_catalog_count() to anon, authenticated",
    );
  });

  it("the landing page renders the live count, never a hardcoded one", () => {
    expect(landingPage).toContain("getPublicCatalogCount()");
    expect(landingPage).toContain("catalogTotal");
    expect(landingPage).not.toContain("51,695");
    expect(landingPage).not.toContain("51_695");
  });

  it("the catalog page description carries no hardcoded count either", () => {
    expect(dictionary).not.toContain("51,695");
    expect(dictionary).not.toContain("৫১,৬৯৫");
  });

  it("the public count helper needs no membership and has a documented fallback", () => {
    expect(catalogServer).toContain("getPublicCatalogCount");
    expect(catalogServer).toContain("public_catalog_count");
    expect(catalogServer).toContain("CATALOG_COUNT_FALLBACK");
    // The public helper must NOT call requireMembership — visitors
    // have no membership. (getCatalogStats keeps its own gate.)
    const helperStart = catalogServer.indexOf("getPublicCatalogCount");
    const helperEnd = catalogServer.indexOf(
      "export async function",
      helperStart + 1,
    );
    const helper = catalogServer.slice(helperStart, helperEnd);
    expect(helper).not.toContain("requireMembership");
  });
});
