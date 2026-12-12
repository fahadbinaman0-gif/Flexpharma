import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import {
  getModuleAccess,
  resolveModuleAccess,
} from "@/lib/server/module-access";
import { todayDhakaISO } from "@/lib/dates";
import {
  medicineDisplayName,
  medicineMatchesQuery,
  medicineSearchRank,
} from "@/lib/search";
import {
  GLOBAL_SEARCH_GROUP_LIMIT,
  GLOBAL_SEARCH_GROUP_PERMISSIONS,
  GLOBAL_SEARCH_MIN_CHARS,
  globalSearchDbWord,
  globalSearchOrFilter,
  sanitizeGlobalSearchTerm,
  type GlobalSearchGroup,
  type GlobalSearchItem,
} from "@/lib/global-search";

/**
 * Global search queries (server only). One call searches every data
 * group the caller may use — medicines, customers, sales,
 * suppliers, prescriptions — each scoped to the caller's own
 * organization (resolved from the authenticated membership; the
 * browser never supplies an organization_id) and gated by the
 * Owner's module switch, resolved once for all groups. A group the
 * role may not use is not queried at all, so patient names (for
 * example) never leave the database for a switched-off role. RLS
 * enforces the same scope in the database.
 *
 * Purchase cost is never selected (cost.view, Feature 8): medicine
 * rows carry stock quantity only.
 *
 * Each group fetches a small candidate set by the query's longest
 * word, then every typed word is matched in code
 * (medicineMatchesQuery), so "napa 500" and two-word names work
 * without a new index or migration.
 */

const CANDIDATE_LIMIT = 25;

type Ctx = Awaited<ReturnType<typeof requireMembership>>;

async function searchMedicines(
  ctx: Ctx,
  term: string,
): Promise<GlobalSearchItem[]> {
  const supabase = await createClient();
  const word = globalSearchDbWord(term);
  const { data, error } = await supabase
    .from("medicines")
    .select("id, brand_name, generic_name, strength, dosage_form, manufacturer, barcode, min_stock")
    .eq("organization_id", ctx.organization.id)
    .eq("is_active", true)
    .or(
      globalSearchOrFilter(
        ["brand_name", "generic_name", "barcode"],
        word,
      ),
    )
    .order("brand_name", { ascending: true })
    .limit(CANDIDATE_LIMIT);
  if (error || !data) return [];

  const matched = data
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
        term,
      ),
    )
    .sort((a, b) => {
      const rank =
        medicineSearchRank(a.brand_name, a.generic_name, term) -
        medicineSearchRank(b.brand_name, b.generic_name, term);
      return rank !== 0 ? rank : a.brand_name.localeCompare(b.brand_name);
    })
    .slice(0, GLOBAL_SEARCH_GROUP_LIMIT);
  if (matched.length === 0) return [];

  // Stock status: unexpired units on hand across batches. Only the
  // quantity columns are selected — never purchase_price.
  const today = todayDhakaISO();
  const { data: batches } = await supabase
    .from("inventory_batches")
    .select("medicine_id, quantity_on_hand, expiry_date")
    .eq("organization_id", ctx.organization.id)
    .in(
      "medicine_id",
      matched.map((medicine) => medicine.id),
    );
  const stockByMedicine = new Map<string, number>();
  for (const batch of batches ?? []) {
    if (batch.expiry_date < today) continue;
    stockByMedicine.set(
      batch.medicine_id,
      (stockByMedicine.get(batch.medicine_id) ?? 0) +
        batch.quantity_on_hand,
    );
  }

  return matched.map((medicine) => ({
    id: medicine.id,
    group: "medicines" as const,
    title: medicineDisplayName(medicine.brand_name, medicine.strength),
    detail:
      [medicine.generic_name, medicine.dosage_form]
        .filter(Boolean)
        .join(" · ") || null,
    href: `/medicines/${medicine.id}`,
    stockQty: stockByMedicine.get(medicine.id) ?? 0,
    minStock: medicine.min_stock,
  }));
}

async function searchCustomers(
  ctx: Ctx,
  term: string,
): Promise<GlobalSearchItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("organization_id", ctx.organization.id)
    .eq("is_active", true)
    .or(globalSearchOrFilter(["name", "phone"], globalSearchDbWord(term)))
    .order("name", { ascending: true })
    .limit(CANDIDATE_LIMIT);
  if (error || !data) return [];
  return data
    .filter((customer) =>
      medicineMatchesQuery([customer.name, customer.phone], term),
    )
    .slice(0, GLOBAL_SEARCH_GROUP_LIMIT)
    .map((customer) => ({
      id: customer.id,
      group: "customers" as const,
      title: customer.name,
      detail: customer.phone,
      href: `/customers/${customer.id}`,
    }));
}

async function searchSales(
  ctx: Ctx,
  term: string,
): Promise<GlobalSearchItem[]> {
  const supabase = await createClient();
  // Invoice / receipt number. The whole term is used (invoice
  // numbers can contain separators the sanitizer keeps, like "-").
  const { data, error } = await supabase
    .from("sales")
    .select("id, invoice_no, total, created_at, customer_name")
    .eq("organization_id", ctx.organization.id)
    .ilike("invoice_no", `%${sanitizeGlobalSearchTerm(term)}%`)
    .order("created_at", { ascending: false })
    .limit(GLOBAL_SEARCH_GROUP_LIMIT);
  if (error || !data) return [];
  return data.map((sale) => ({
    id: sale.id,
    group: "sales" as const,
    title: sale.invoice_no,
    detail: sale.customer_name,
    href: `/sales/${sale.id}`,
    saleTotal: Number(sale.total),
    saleDate: sale.created_at,
  }));
}

async function searchSuppliers(
  ctx: Ctx,
  term: string,
): Promise<GlobalSearchItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("id, name, phone")
    .eq("organization_id", ctx.organization.id)
    .eq("is_active", true)
    .or(globalSearchOrFilter(["name", "phone"], globalSearchDbWord(term)))
    .order("name", { ascending: true })
    .limit(CANDIDATE_LIMIT);
  if (error || !data) return [];
  return data
    .filter((supplier) =>
      medicineMatchesQuery([supplier.name, supplier.phone], term),
    )
    .slice(0, GLOBAL_SEARCH_GROUP_LIMIT)
    .map((supplier) => ({
      id: supplier.id,
      group: "suppliers" as const,
      title: supplier.name,
      detail: supplier.phone,
      href: `/suppliers/${supplier.id}`,
    }));
}

async function searchPrescriptions(
  ctx: Ctx,
  term: string,
): Promise<GlobalSearchItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prescriptions")
    .select("id, patient_name, patient_phone, doctor_name")
    .eq("organization_id", ctx.organization.id)
    .or(
      globalSearchOrFilter(
        ["patient_name", "patient_phone"],
        globalSearchDbWord(term),
      ),
    )
    .order("created_at", { ascending: false })
    .limit(CANDIDATE_LIMIT);
  // A missing table (migration 0045 not applied where this runs)
  // is an empty group, never a crash — same rule as the
  // prescriptions pages.
  if (error || !data) return [];
  return data
    .filter((prescription) =>
      medicineMatchesQuery(
        [prescription.patient_name, prescription.patient_phone],
        term,
      ),
    )
    .slice(0, GLOBAL_SEARCH_GROUP_LIMIT)
    .map((prescription) => ({
      id: prescription.id,
      group: "prescriptions" as const,
      title: prescription.patient_name,
      detail:
        [prescription.patient_phone, prescription.doctor_name]
          .filter(Boolean)
          .join(" · ") || null,
      href: `/prescriptions/${prescription.id}`,
    }));
}

const GROUP_SEARCHERS = {
  medicines: searchMedicines,
  customers: searchCustomers,
  sales: searchSales,
  suppliers: searchSuppliers,
  prescriptions: searchPrescriptions,
} as const;

/**
 * Search every data group the caller may use, in parallel. Groups
 * with no matches are omitted; the palette adds the Pages group
 * itself (computed in the browser from the nav definition).
 */
export async function searchGlobal(
  term: string,
): Promise<GlobalSearchGroup[]> {
  const clean = sanitizeGlobalSearchTerm(term);
  if (clean.length < GLOBAL_SEARCH_MIN_CHARS) return [];
  const ctx = await requireMembership();
  const overrides =
    ctx.membership.role === "owner"
      ? {}
      : await getModuleAccess(ctx.organization.id, ctx.membership.role);

  const allowed = (
    Object.keys(GROUP_SEARCHERS) as Array<keyof typeof GROUP_SEARCHERS>
  ).filter((group) =>
    resolveModuleAccess(
      ctx.membership.role,
      GLOBAL_SEARCH_GROUP_PERMISSIONS[group],
      overrides,
    ),
  );

  const results = await Promise.all(
    allowed.map(async (group) => ({
      id: group,
      items: await GROUP_SEARCHERS[group](ctx, clean),
    })),
  );
  return results.filter((group) => group.items.length > 0);
}
