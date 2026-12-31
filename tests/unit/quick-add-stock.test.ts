import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { catalogRowIsStocked, medicineDisplayName } from "@/lib/search";
import { quickAddStockSchema } from "@/lib/validation/inventory";

/**
 * One-tap add to stock (2026-12-03): a catalog row — POS search,
 * catalog, Directory — gets a batch in one small form, so a
 * stock-out is fixed where it is found. The server action copies
 * the catalog row into the pharmacy when needed and adds the batch;
 * it never redirects, the list refreshes where it is.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

const valid = {
  batchNo: "STK-20261203-482",
  expiryDate: "2027-12-01",
  purchasePrice: "25",
  sellingPrice: "30",
  quantity: "10",
};

describe("medicineDisplayName (no strength twice)", () => {
  it("keeps the strength when the brand does not carry it", () => {
    expect(medicineDisplayName("Napa", "120 mg/5 ml")).toBe(
      "Napa 120 mg/5 ml",
    );
    expect(medicineDisplayName("Toti", "1 mg")).toBe("Toti 1 mg");
  });

  it("drops the strength when the brand already ends with it", () => {
    expect(medicineDisplayName("Thyrox 100 mcg", "100 mcg")).toBe(
      "Thyrox 100 mcg",
    );
    expect(medicineDisplayName("Napa 500 mg", "500 mg")).toBe(
      "Napa 500 mg",
    );
  });

  it("drops the strength when the brand carries only its number", () => {
    expect(medicineDisplayName("Amotid 500", "500 mg")).toBe("Amotid 500");
    expect(medicineDisplayName("Anclog 75", "75 mg")).toBe("Anclog 75");
    expect(medicineDisplayName("Prazover 40", "40 mg")).toBe("Prazover 40");
    expect(medicineDisplayName("Seclo 20", "20 mg")).toBe("Seclo 20");
  });

  it("does not drop a different strength that shares a prefix", () => {
    expect(medicineDisplayName("X 500", "5000 mg")).toBe("X 500 5000 mg");
    expect(medicineDisplayName("Y 10", "100 mg")).toBe("Y 10 100 mg");
  });

  it("handles a missing brand or strength", () => {
    expect(medicineDisplayName(null, "500 mg")).toBe("500 mg");
    expect(medicineDisplayName("Napa", null)).toBe("Napa");
    expect(medicineDisplayName(null, null)).toBe("");
  });
});

describe("medicineDisplayName (catalog mess, 2026-12-04)", () => {
  it("collapses the catalog's double spaces and matches glued units", () => {
    // Real catalog rows: the brand carries double spaces and the
    // unit glued to the number while the strength is spaced.
    expect(medicineDisplayName("Amotid    250", "250 mg")).toBe(
      "Amotid 250",
    );
    expect(medicineDisplayName("J Zinc    10mg/5ml", "10 mg/5 ml")).toBe(
      "J Zinc 10mg/5ml",
    );
    expect(medicineDisplayName("Remophos 667mg", "667 mg")).toBe(
      "Remophos 667mg",
    );
    expect(medicineDisplayName("Repotyn 5%", "5 %")).toBe("Repotyn 5%");
  });

  it("merges a strength that only adds a qualifier", () => {
    expect(medicineDisplayName("Zitum    500 mg", "500 mg/vial")).toBe(
      "Zitum 500 mg/vial",
    );
    expect(medicineDisplayName("Minolac    30 mg", "30 mg/ml")).toBe(
      "Minolac 30 mg/ml",
    );
    expect(medicineDisplayName("Avlosef    1 gm", "1 gm/vial")).toBe(
      "Avlosef 1 gm/vial",
    );
    expect(medicineDisplayName("Zitum    1g", "1 gm/vial")).toBe(
      "Zitum 1g/vial",
    );
  });

  it("treats .5 as 0.5 and a percent as its gm/ml spelling", () => {
    expect(medicineDisplayName("Clozepam    0.5", ".5 mg")).toBe(
      "Clozepam 0.5",
    );
    expect(medicineDisplayName("Lidocaine 1%", "1 gm/100 gm")).toBe(
      "Lidocaine 1%",
    );
    expect(medicineDisplayName("Contova 0.1%", "1 mg/ml")).toBe(
      "Contova 0.1%",
    );
    expect(medicineDisplayName("Sodium Chloride.9%", "9 mg/ml")).toBe(
      "Sodium Chloride.9%",
    );
  });

  it("treats a form or release word after the number as no unit", () => {
    expect(medicineDisplayName("Abaclor 375 ER", "375 mg")).toBe(
      "Abaclor 375 ER",
    );
    expect(medicineDisplayName("Pantex 40 IV", "40 mg/vial")).toBe(
      "Pantex 40 IV",
    );
    expect(medicineDisplayName("X 500 mg Tablet", "500 mg")).toBe(
      "X 500 mg Tablet",
    );
  });

  it("still prints both for a combination whose order differs", () => {
    // "Tenocab 5/25" + "5 mg + 25 mg": the brand carries both
    // numbers but the strength lists them in the other form — the
    // honest fallback is to show both (512 such rows of 51,755).
    expect(medicineDisplayName("Tenocab    5/25", "5 mg + 25 mg")).toBe(
      "Tenocab 5/25 5 mg + 25 mg",
    );
  });
});

describe("catalogRowIsStocked (pure dedup for POS search)", () => {
  const stocked = [
    {
      medicine: {
        brand_name: "Seclo 20",
        generic_name: "Omeprazole",
        strength: "20 mg",
        dosage_form: "Capsule",
        manufacturer: "Square Pharmaceuticals PLC",
      },
    },
  ];
  const same = {
    brand_name: "Seclo 20",
    generic_name: "Omeprazole",
    strength: "20 mg",
    dosage_form: "Capsule",
    manufacturer: "Square Pharmaceuticals PLC",
  };
  it("matches the same medicine across case, spaces and punctuation", () => {
    expect(catalogRowIsStocked(same, stocked)).toBe(true);
    expect(
      catalogRowIsStocked(
        { ...same, brand_name: " seclo-20 " },
        stocked,
      ),
    ).toBe(true);
  });

  it("does not match a different strength, form or maker", () => {
    expect(
      catalogRowIsStocked({ ...same, strength: "40 mg" }, stocked),
    ).toBe(false);
    expect(
      catalogRowIsStocked({ ...same, dosage_form: "Tablet" }, stocked),
    ).toBe(false);
    expect(
      catalogRowIsStocked(
        { ...same, manufacturer: "Beximco Pharmaceuticals Ltd." },
        stocked,
      ),
    ).toBe(false);
  });

  it("treats a null field as empty on both sides", () => {
    expect(
      catalogRowIsStocked(
        { ...same, manufacturer: null },
        [
          {
            medicine: { ...stocked[0].medicine, manufacturer: null },
          },
        ],
      ),
    ).toBe(true);
    expect(
      catalogRowIsStocked({ ...same, manufacturer: null }, stocked),
    ).toBe(false);
  });
});

describe("quickAddStockSchema (client form)", () => {
  it("accepts a complete batch", () => {
    expect(quickAddStockSchema.safeParse(valid).success).toBe(true);
  });

  it("refuses a selling price of ৳0 — a ৳0 batch can never be sold at POS", () => {
    expect(
      quickAddStockSchema.safeParse({ ...valid, sellingPrice: "0" }).success,
    ).toBe(false);
  });

  it("allows a purchase price of 0 — a free item can still be bought in", () => {
    expect(
      quickAddStockSchema.safeParse({ ...valid, purchasePrice: "0" }).success,
    ).toBe(true);
  });

  it("refuses a zero quantity and a non-date expiry", () => {
    expect(
      quickAddStockSchema.safeParse({ ...valid, quantity: "0" }).success,
    ).toBe(false);
    expect(
      quickAddStockSchema.safeParse({ ...valid, quantity: "2.5" }).success,
    ).toBe(false);
    expect(
      quickAddStockSchema.safeParse({ ...valid, expiryDate: "12/01/2027" })
        .success,
    ).toBe(false);
    expect(
      quickAddStockSchema.safeParse({ ...valid, expiryDate: "2027-02-30" })
        .success,
    ).toBe(false);
  });
});

describe("quick add to stock wiring (static checks only)", () => {
  it("the action reuses an added medicine, copies a new one in, and adds the batch without redirecting", () => {
    const actions = read("src/lib/server/inventory-actions.ts");
    expect(actions).toContain("export async function quickAddStockAction");
    expect(actions).toContain('requirePermission("inventory.manage")');
    expect(actions).toContain("findCatalogMedicineId(entry, keys)");
    expect(actions).toContain("canPerformForOrg(");
    expect(actions).toContain('"medicines.manage"');
    expect(actions).toContain("checkMedicineLimit()");
    expect(actions).toContain('supabase.rpc("add_batch"');
    expect(actions).toContain('revalidatePath("/pos")');
    // The action returns a result; it never redirects away from the
    // screen the button sits on.
    const start = actions.indexOf("export async function quickAddStockAction");
    const end = actions.indexOf("export async function adjustStockAction");
    const body = actions.slice(start, end);
    // Since camera scanning (2026-12-12) the success return can
    // carry a message (a scanned barcode that could not be saved
    // because another medicine owns it) — still no redirect.
    expect(body).toContain("return { ok: true, message };");
    expect(body).toContain('formData.get("barcode")');
    expect(body).not.toContain("redirectWithToast");
  });

  it("catalog lookups can return the pharmacy's own medicine id", () => {
    const catalog = read("src/lib/server/catalog.ts");
    expect(catalog).toContain("export function findCatalogMedicineId");
    expect(catalog).toContain("id, brand_name, generic_name");
  });

  it("one shared button + dialog serves every surface", () => {
    const button = read("src/components/medicines/add-stock-button.tsx");
    expect(button).toContain("export function AddStockButton");
    expect(button).toContain("quickAddStockAction(formData)");
    expect(button).toContain("toast.success(t.common.saved)");
    expect(button).toContain("router.refresh()");
    expect(button).toContain("STK-");
    expect(button).toContain("entry.retail_price");
  });

  it("POS offers the catalog rows it does not stock, in both search boxes", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).toContain("useCatalogMatchesForStock");
    expect(pos).toContain("searchCatalogForStockAction");
    expect(pos).toContain("catalogRowIsStocked(entry, sellable)");
    // Every search shows the out-of-stock rows, not only searches
    // with no direct match: the hook takes the stocked list, not a
    // direct-match count.
    expect(pos).toContain("useCatalogMatchesForStock(query, sellable, online)");
    expect(pos).toContain("useCatalogMatchesForStock(\n    browseQuery,");
    expect(pos).toContain("stockSection(\n                  quickStockMatches,");
    expect(pos).toContain("stockSection(\n                          browseStockMatches,");
    expect(pos).toContain("t.pos.notInStockHeading");
    expect(pos).toContain("t.pos.outOfStock");
    // Same brand + strength from different makers must be told
    // apart: the row shows the manufacturer under the brand.
    expect(pos).toContain("entry.manufacturer");
    expect(pos).toContain("canAddStock");
    expect(pos).toContain('useWatch({ control, name: "branchId" })');
  });

  it("catalog, Directory and the catalog detail page all carry the button", () => {
    expect(
      read("src/components/medicines/catalog-live-search.tsx"),
    ).toContain("AddStockButton");
    expect(
      read("src/app/(dashboard)/directory/brands/[brand]/page.tsx"),
    ).toContain("AddStockButton");
    expect(
      read("src/app/(dashboard)/directory/generics/[name]/page.tsx"),
    ).toContain("AddStockButton");
    expect(
      read("src/app/(dashboard)/medicines/catalog/[id]/page.tsx"),
    ).toContain("AddStockButton");
  });

  it("dictionary carries the not-in-stock labels in both locales", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain(
      'notInStockHeading: "Not in stock — add to stock"',
    );
    expect(dictionary).toContain(
      'notInStockNote: "From the catalog. Add one to stock and it can be sold right away."',
    );
    expect(dictionary).toContain('outOfStock: "Out of stock"');
    expect(dictionary).toContain(
      'notInStockHeading: "স্টকে নেই — স্টকে যোগ করুন"',
    );
    expect(dictionary).toContain(
      'notInStockNote: "ক্যাটালগ থেকে। একটাকে স্টকে যোগ করলেই এখনই বেচা যাবে।"',
    );
    expect(dictionary).toContain('outOfStock: "স্টকে নেই"');
  });
});

describe("POS list shows out-of-stock medicines as 0 in stock rows", () => {
  it("the page passes the pharmacy's unsellable medicines to POS", () => {
    const page = read("src/app/(dashboard)/pos/page.tsx");
    expect(page).toContain("listMedicines()");
    expect(page).toContain("outOfStock={outOfStock}");
  });

  it("POS renders them in the same list, 0 in stock, tap to open the card", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).toContain("outOfStock: MedicineRow[]");
    expect(pos).toContain("outOfStockRow");
    expect(pos).toContain("setStockMedicine(medicine)");
    expect(pos).toContain('t.pos.inStock.replace("{n}", "0")');
    expect(pos).toContain("AddStockDialog");
    expect(pos).toContain("medicineId={stockMedicine.id}");
    expect(pos).toContain("medicineDisplayName(");
  });

  it("the quick-add action takes the pharmacy's own medicine id", () => {
    const actions = read("src/lib/server/inventory-actions.ts");
    expect(actions).toContain('formData.get("medicineId")');
    expect(actions).toContain("getMedicine(medicineIdField)");
    expect(actions).toContain("findCatalogMedicineId(entry, keys)");
    expect(actions).toContain("checkMedicineLimit()");
  });

  it("the stock card is shared by the button and the POS rows", () => {
    const button = read("src/components/medicines/add-stock-button.tsx");
    expect(button).toContain("export function AddStockDialog");
    expect(button).toContain("export function AddStockButton");
    expect(button).toContain("medicineId");
    expect(button).toContain("medicineDisplayName(");
  });
});

describe("saved stock stops reading as out of stock, and a blocked save says so", () => {
  it("the catalog lookup filters stocked rows at render, not in the effect", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    // The effect stores the raw rows; the visible list filters
    // against the current stocked list. After a save the refreshed
    // sellable list arrives at once, so the just-stocked row leaves
    // the out-of-stock section immediately — filtering in the
    // effect would keep the stale rows until the next slow lookup.
    expect(pos).toContain("if (requestId.current === id) {");
    expect(pos).toContain("setCachedSearch(cacheKey, found);");
    expect(pos).toContain("setRows(found);");
    expect(pos).toContain(
      "rows.filter((entry) => !catalogRowIsStocked(entry, sellable))",
    );
  });

  it("the card names the missing fields in one big alert after a failed save", () => {
    const button = read("src/components/medicines/add-stock-button.tsx");
    expect(button).toContain("isSubmitted");
    expect(button).toContain("missingFields");
    expect(button).toContain("fillMissingFields");
    expect(button).toContain('["sellingPrice", stripPieces ? inv.sellingPriceStrip : inv.sellingPrice]');
    expect(button).toContain('["expiryDate", inv.expiryDate]');
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain(
      'fillMissingFields: "Please fill in: {fields}"',
    );
    expect(dictionary).toContain(
      'fillMissingFields: "অনুগ্রহ করে পূরণ করুন: {fields}"',
    );
  });

  it("the POS search-row card lives beside the sale form, never inside it", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    // A form cannot live inside another form: the search rows used
    // to render AddStockButton (a form) inside the sale form, so
    // Save submitted the sale form instead — the page reloaded to
    // /pos?quantity=... and nothing was saved, with no error at
    // all. The row button now only opens one shared card rendered
    // beside the sale form, next to the 0-in-stock card.
    expect(pos).not.toContain("AddStockButton");
    expect(pos).toContain("setStockEntry(entry)");
    expect(pos).toContain("entry={stockEntry}");
    expect(pos).toContain("onClose={() => setStockEntry(null)}");
  });
});

describe("POS search: one letter works, generic searches rank big brands first, rest load gradually", () => {
  it("the catalog lookup runs from a single letter, and the alternatives derive from its rows", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    // The catalog lookup still gates on one letter in its effect
    // (and skips entirely while offline — the counter shows only
    // its stocked medicines then).
    expect(pos).toContain("if (trimmed.length < 1 || !online) return;");
    expect(pos).toContain("term.trim().length >= 1");
    // The alternatives no longer run their own lookup (and its own
    // gate) — they derive from the catalog rows, gated the same way
    // inside the memo.
    expect(pos).toContain(
      "if (term.trim().length < 1 || directCount > 0) return [];",
    );
    expect(pos).not.toContain(
      "if (trimmed.length < 1 || directCount > 0) return;",
    );
  });

  it("the out-of-stock section shows 8 first and reveals 10 more per tap", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).toContain("setQuickVisible(8)");
    expect(pos).toContain("setBrowseVisible(8)");
    expect(pos).toContain("() => setQuickVisible((v) => v + 10)");
    expect(pos).toContain("() => setBrowseVisible((v) => v + 10)");
    expect(pos).toContain("t.pos.showMore");
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain('showMore: "Show more ({n})"');
    expect(dictionary).toContain('showMore: "আরও দেখুন ({n})"');
  });

  it("migration 0037 ranks catalog rows by manufacturer size within a tier", () => {
    const migration = read(
      "supabase/migrations/0037_catalog_manufacturer_rank.sql",
    );
    expect(migration).toContain("manufacturer_counts");
    expect(migration).toContain("mc.brand_count desc nulls last");
    expect(migration).toContain("m.brand_name asc");
    expect(migration).toContain(
      "create or replace function public.search_catalog_smart(",
    );
  });

  it("migration 0038 puts real brands from big makers first for a generic query", () => {
    const migration = read(
      "supabase/migrations/0038_catalog_generic_rank.sql",
    );
    // 0037's within-tier order left "paracetamol" (the brand) above
    // Napa/Ace for a generic search — verified live. 0038 first
    // asks whether the query IS a generic, and if so orders by
    // manufacturer size, then real brands before generic-named
    // products, then the tiers.
    expect(migration).toContain("v_is_generic");
    expect(migration).toContain("generic_norm = v_norm_term");
    expect(migration).toContain("m.brand_norm like");
    expect(migration).toContain("mc.brand_count desc nulls last");
    expect(migration).toContain(
      "create or replace function public.search_catalog_smart(",
    );
  });

  it("migration 0039 keeps one row per brand family for a generic query", () => {
    const migration = read(
      "supabase/migrations/0039_catalog_brand_family_rank.sql",
    );
    // 0038's order still buried Napa (64th) behind one maker's
    // many strengths — verified live. 0039 counts each maker's
    // share of THIS query's matches and keeps one row per brand
    // family (first word of the brand), so Napa/Ace reach the
    // first 8. A brand query keeps the plain tier order.
    expect(migration).toContain("with filtered as (");
    expect(migration).toContain("manufacturer_counts");
    expect(migration).toContain("distinct on");
    expect(migration).toContain("split_part(d.brand_name");
    expect(migration).toContain("generic_named");
    expect(migration).toContain("ranked.brand_count desc nulls last");
    expect(migration).toContain(
      "create or replace function public.search_catalog_smart(",
    );
  });
});

describe("Add stock expiry date: Day / Month / Year, not mm/dd/yyyy", () => {
  it("the expiry field is three dropdowns in Bangladeshi order, years ahead", () => {
    const field = read(
      "src/components/medicines/expiry-date-field.tsx",
    );
    // The native <input type="date"> showed US mm/dd/yyyy on the
    // user's phone (Add stock card, 2026-12-04) — the same reason
    // the date of birth field is dropdowns. A batch expiry is
    // always ahead, so the years run this year to +15 (the birth
    // field runs 101 years back).
    expect(field).toContain("export function ExpiryDateField");
    expect(field).toContain("dobPick(parts, change)");
    expect(field).toContain("parseDateParts(value)");
    expect(field).toContain("thisYear + i");
    expect(field).toContain("length: 16");
    // Only dropdowns, no native date input (the comment mentions
    // the old input by name, so assert on the element instead).
    expect(field).toContain("<PremiumSelect");
    expect(field).not.toContain("<Input");
  });

  it("the Add stock card uses the dropdown field, not the native date input", () => {
    const button = read(
      "src/components/medicines/add-stock-button.tsx",
    );
    expect(button).toContain("ExpiryDateField");
    expect(button).toContain("Controller");
    expect(button).toContain('name="expiryDate"');
    expect(button).toContain('id="quick-stock-expiryDate"');
    expect(button).not.toContain('{ type: "date" }');
  });
});

describe("POS stocked list: a few rows, then a More button", () => {
  it("POS uses the lean catalog action — no `added` flag, no second membership lookup", () => {
    const actions = read("src/lib/server/catalog-actions.ts");
    // searchCatalogAction also loads the pharmacy's medicine keys to
    // mark rows "Added" — POS never shows that badge (it filters
    // against its own stocked list), so POS pays a leaner action:
    // one membership lookup and one RPC per search instead of two
    // lookups, two clients and an extra query.
    expect(actions).toContain(
      "export async function searchCatalogForStockAction",
    );
    expect(actions).toContain("return searchCatalog(term);");
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).toContain("searchCatalogForStockAction(trimmed)");
    expect(pos).not.toContain("searchCatalogAction(");
  });

  it("the quick list shows the 3 most recently sold first, +5 per tap, Show less at the end", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    // Owner (2026-12-12): default list = 3 most recently sold
    // only, "Show more" reveals the rest, "Show less" appears
    // once everything is shown and folds back to 3. Typed search
    // and the Browse dialog keep a 5-row first page.
    expect(pos).toContain("useState(POS_RECENT_COUNT)");
    expect(pos).toContain("POS_SEARCH_COUNT");
    expect(pos).toContain("setQuickStockVisible((v) => v + POS_PAGE_SIZE)");
    expect(pos).toContain("setBrowseStockVisible(");
    expect(pos).toContain(".slice(0, quickStockVisible)");
    expect(pos).toContain(".slice(0, browseStockVisible)");
    expect(pos).toContain("t.pos.showMore");
    expect(pos).toContain("t.pos.showLess");
    expect(pos).toContain("orderPosDefaultList(effectiveSellable, recentMedicineIds)");
    expect(pos).not.toContain("sellable.slice(0, 8)");
  });
});
