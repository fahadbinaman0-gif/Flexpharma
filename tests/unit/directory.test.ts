import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { decodeDirectoryParam } from "@/lib/server/directory";

/**
 * Static guard for the Medicine Directory (migration 0035 + pages):
 * the SQL that powers the browse lists must actually be present, the
 * server layer must call it behind a membership check, and the nav
 * item must carry the Medicines permission so the module switch
 * gates it like the catalog. This does NOT prove anything against a
 * live database — that needs the migration run in Supabase and a
 * live check. It only proves the files shipped with the required
 * statements.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

const migration = read("supabase/migrations/0035_medicine_directory.sql");
const directoryServer = read("src/lib/server/directory.ts");
const navigation = read("src/lib/navigation.ts");
const landing = read("src/app/(dashboard)/directory/page.tsx");
const brandsPage = read("src/app/(dashboard)/directory/brands/page.tsx");
const brandPage = read(
  "src/app/(dashboard)/directory/brands/[brand]/page.tsx",
);
const genericsPage = read("src/app/(dashboard)/directory/generics/page.tsx");
const genericPage = read(
  "src/app/(dashboard)/directory/generics/[name]/page.tsx",
);
const companiesPage = read(
  "src/app/(dashboard)/directory/companies/page.tsx",
);
const companyPage = read(
  "src/app/(dashboard)/directory/companies/[name]/page.tsx",
);
const formsPage = read("src/app/(dashboard)/directory/forms/page.tsx");
const search = read("src/components/directory/directory-search.tsx");
const catalogDetail = read(
  "src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
);

const RPCS = [
  "directory_counts",
  "directory_brands",
  "directory_generics",
  "directory_companies",
  "directory_forms",
  "directory_company_stats",
  "directory_generic_brands",
  "directory_generic_filters",
  "directory_brand_variants",
];

describe("Medicine Directory migration 0035 (static checks only)", () => {
  it("creates all nine browse RPCs as security definer", () => {
    for (const rpc of RPCS) {
      expect(migration).toContain(
        `create or replace function public.${rpc}(`,
      );
    }
    expect(migration).toContain("security definer");
  });

  it("revokes every RPC from public and grants it to authenticated", () => {
    for (const rpc of RPCS) {
      expect(migration).toContain(
        `revoke all on function public.${rpc}`,
      );
      expect(migration).toContain(
        `grant execute on function public.${rpc}`,
      );
    }
    expect(migration).not.toMatch(/grant execute[^;]*to anon/);
  });

  it("pages results with a total_count window column", () => {
    expect(migration).toContain("count(*) over () as total_count");
  });

  it("migration 0036 revokes the directory RPCs from anon and service_role explicitly", () => {
    // 0035 only revoked from public, which does not remove the
    // direct grants Supabase default privileges hand out.
    const fix = read("supabase/migrations/0036_directory_rpc_grants.sql");
    for (const rpc of RPCS) {
      expect(fix).toContain(`on function public.${rpc}`);
    }
    expect(fix).toMatch(/from anon, service_role/);
    expect(fix).not.toMatch(/grant execute[^;]*to anon/);
  });
});

describe("Medicine Directory server layer", () => {
  it("requires a membership before every directory read", () => {
    expect(directoryServer).toContain("requireMembership()");
    // Every exported read goes through it — no bare RPC call first.
    expect(directoryServer.match(/requireMembership\(\)/g)?.length).toBeGreaterThan(5);
  });

  it("decodes percent-encoded route params and tolerates a literal percent", () => {
    expect(decodeDirectoryParam("N%20Cal-D")).toBe("N Cal-D");
    expect(decodeDirectoryParam("Square%20Formulations%20Ltd.")).toBe(
      "Square Formulations Ltd.",
    );
    expect(decodeDirectoryParam("Napa")).toBe("Napa");
    // A lone "%" is not valid encoding — the raw value survives.
    expect(decodeDirectoryParam("100%")).toBe("100%");
  });

  it("exposes the browse, detail and suggestion reads", () => {
    for (const fn of [
      "getDirectoryCounts",
      "listDirectoryBrands",
      "listDirectoryGenerics",
      "listDirectoryCompanies",
      "listDirectoryForms",
      "getDirectoryCompanyStats",
      "listDirectoryGenericBrands",
      "getDirectoryGenericFilters",
      "listDirectoryBrandVariants",
      "searchDirectorySuggestions",
    ]) {
      expect(directoryServer).toContain(`export async function ${fn}`);
    }
  });

  it("caps suggestions at 8 rows through the ranked smart search", () => {
    expect(directoryServer).toContain('p_limit: 8');
    expect(directoryServer).toContain('search_catalog_smart');
  });
});

describe("Medicine Directory navigation and pages", () => {
  it("adds a Directory nav item gated by the Medicines module", () => {
    expect(navigation).toContain('href: "/directory"');
    expect(navigation).toContain('labelKey: "directory"');
    expect(navigation).toContain('permission: "medicines.manage"');
  });

  it("landing shows live search plus the four browse cards", () => {
    expect(landing).toContain("DirectorySearch");
    expect(landing).toContain("getDirectoryCounts");
    for (const href of [
      "/directory/brands",
      "/directory/generics",
      "/directory/companies",
      "/directory/forms",
    ]) {
      expect(landing).toContain(href);
    }
  });

  it("browse lists use letter nav, search and pagination", () => {
    for (const page of [brandsPage, genericsPage, companiesPage]) {
      expect(page).toContain("LetterNav");
      expect(page).toContain("DirectoryPagination");
    }
  });

  it("brand page lists variants and links on to generic and company", () => {
    expect(brandPage).toContain("listDirectoryBrandVariants");
    expect(brandPage).toContain("/directory/generics/");
    expect(brandPage).toContain("/directory/companies/");
  });

  it("generic page filters by company and strength and sorts by name or price", () => {
    expect(genericPage).toContain("getDirectoryGenericFilters");
    expect(genericPage).toContain("listDirectoryGenericBrands");
    expect(genericPage).toContain('value="price"');
  });

  it("company page shows stats and its brands", () => {
    expect(companyPage).toContain("getDirectoryCompanyStats");
    expect(companyPage).toContain("listDirectoryBrands");
  });

  it("forms page links each form to the brands list", () => {
    expect(formsPage).toContain("listDirectoryForms");
    expect(formsPage).toContain("/directory/brands?form=");
  });

  it("search suggestions show a dosage-form icon and link to detail", () => {
    // Icon tile lives in the shared catalog row now.
    expect(search).toContain("CatalogMedicineRow");
    expect(search).toContain("/medicines/catalog/");
    expect(search).toContain("searchDirectorySuggestionsAction");
  });

  it("the form icon covers the catalog's big liquid and infusion forms", () => {
    // "Liquid" is the catalog's second-biggest form (7,602 rows) —
    // it used to fall through to the generic package icon. POS rows
    // now show the same icon, so the mapping has to be right there
    // too (user, 2026-12-04).
    const icon = read(
      "src/components/directory/dosage-form-icon.tsx",
    );
    expect(icon).toContain('form.includes("liquid")');
    expect(icon).toContain('form.includes("elixir")');
    expect(icon).toContain('form.includes("infusion")');
  });

  it("tablet and capsule get different icons, so they can be told apart", () => {
    // Both used to return the same Pill — the user pointed out they
    // looked identical (2026-12-04). They are now colourful solid
    // icons like the medicine directory he showed: a round tablet in
    // three-quarter view (white elliptical top with a score line,
    // blue side wall below), and a red-and-blue two-tone capsule.
    const icon = read(
      "src/components/directory/dosage-form-icon.tsx",
    );
    expect(icon).toContain('form.includes("capsule")');
    expect(icon).toContain('form.includes("tablet")');
    expect(icon).toContain("return CapsuleIcon;");
    expect(icon).toContain("return TabletIcon;");
    expect(icon).toContain('fill="#E53935"');
    expect(icon).toContain('fill="#1E88E5"');
    expect(icon).toContain('cx="12" cy="9"');
    expect(icon).toContain("M5.5 6.8");
  });

  it("syrup and drops get different icons, so they can be told apart", () => {
    // Both used to return the same Droplets — the user pointed out
    // they looked identical (2026-12-04). Syrup (and the other
    // bottled liquids) gets a bottle with a cap and amber liquid;
    // drops get a single blue droplet.
    const icon = read(
      "src/components/directory/dosage-form-icon.tsx",
    );
    expect(icon).toContain('form.includes("syrup")');
    expect(icon).toContain('form.includes("drop")');
    expect(icon).toContain("return SyrupBottleIcon;");
    expect(icon).toContain("return DropletIcon;");
    expect(icon).toContain('fill="#E65100"');
    expect(icon).toContain('fill="#2196F3"');
    expect(icon).toContain("M10 4.5v3");
  });

  it("catalog detail shows other variants of the same brand", () => {
    expect(catalogDetail).toContain("listDirectoryBrandVariants");
    expect(catalogDetail).toContain("t.directory.alsoAvailable");
  });
});
