import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { CatalogLiveSearch } from "@/components/medicines/catalog-live-search";
import { PREMIUM_CARD } from "@/components/inventory/premium-styles";
import {
  catalogAlreadyAdded,
  getCatalogStats,
  listMedicineKeys,
  searchCatalog,
} from "@/lib/server/catalog";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

type CatalogSystem = MedicineCatalogRow["system"];

const SYSTEMS: CatalogSystem[] = [
  "allopathic",
  "ayurvedic",
  "herbal",
  "homeopathic_biochemic",
  "unani",
];

/**
 * Medicine catalog (Phase 15, display polish 2026-12-01) — the
 * Bangladesh reference list (BDMedData / DGDA registry, CC BY 4.0).
 * A stats strip shows how the medicines split by system, and the
 * search box below it searches live as the user types (see
 * CatalogLiveSearch) — no Enter key, no page refresh. Every row
 * links to a detail page. Search by brand or generic name and add a
 * row to the pharmacy in one tap. The catalog itself is never edited:
 * the copy becomes the pharmacy's own medicine (data_source =
 * 'catalog'), and its batch prices are set by the pharmacy — the
 * DGDA retail price shown here is reference only.
 * Staff can browse; adding needs the Medicines module switched on
 * for Staff by the Owner (the module switch is the authority).
 */
export default async function CatalogPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; system?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const q = params.q ?? "";
  const system = SYSTEMS.includes(params.system as CatalogSystem)
    ? (params.system as CatalogSystem)
    : undefined;
  const stats = await getCatalogStats();
  const total = SYSTEMS.reduce((sum, s) => sum + (stats[s] ?? 0), 0);
  const role = await getCurrentRole();
  const membership = await getActiveMembershipForUser();
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  // The one-tap Add to stock needs the Owner's Inventory switch.
  const canAddStock = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "inventory.manage",
      )
    : false;
  const t = await getServerDictionary();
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

  // First paint for a shared link (?q=...): the live search takes
  // over from here, so the user never waits for a second fetch.
  let initialResults: Array<MedicineCatalogRow & { added: boolean }> = [];
  if (q !== "") {
    const results = await searchCatalog(q, system);
    const keys = await listMedicineKeys();
    initialResults = results.map((entry) => ({
      ...entry,
      added: catalogAlreadyAdded(entry, keys),
    }));
  }

  return (
    <div>
      <BackLink href="/medicines" label={t.inventory.backToMedicines} />
      <PageHeader
        title={t.catalog.title}
        description={t.catalog.description}
      />

      <div className="mb-4 grid grid-cols-3 gap-2 lg:grid-cols-6">
        <Card className={PREMIUM_CARD}>
          <CardContent className="px-3 py-3">
            <p className="truncate text-[11px] font-medium text-muted-foreground">{t.catalog.totalMedicines}</p>
            <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
              {total > 0 ? total.toLocaleString("en-US") : "—"}
            </p>
          </CardContent>
        </Card>
        {SYSTEMS.map((s) => (
          <Card key={s}>
            <CardContent className="px-3 py-3">
              <p className="truncate text-[11px] font-medium text-muted-foreground">{systemLabel(s)}</p>
              <p className="mt-0.5 truncate text-xl font-bold tabular-nums">
                {(stats[s] ?? 0).toLocaleString("en-US")}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <CatalogLiveSearch
        initialQuery={q}
        initialSystem={system}
        initialResults={initialResults}
        canManage={canManage}
        canAddStock={canAddStock}
      />

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
