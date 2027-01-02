"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PremiumSelect } from "@/components/ui/premium-select";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatDateBD } from "@/lib/dates";
import { medicineDisplayName, medicineMatchesQuery } from "@/lib/search";
import {
  bringAgainKey,
  bringAgainPurchaseLines,
  groupBringAgainByCompany,
  sortBringAgain,
  type BringAgainItem,
} from "@/lib/bring-again";
import {
  addBringAgain,
  markBroughtBringAgain,
  removeBringAgain,
  updateBringAgainQty,
} from "@/lib/server/bring-again";
import type { MedicineRow, SupplierRow } from "@/lib/supabase/database.types";

/**
 * Dedicated "Bring again / আবার আনতে হবে" page board (owner request
 * 2027-01-01, /pos/bring-again). POS top button beside Add medicine
 * opens this page: search the pharmacy's own medicines or write a
 * name by hand, note how many to bring, and read the list back
 * company-wise with overall serial numbers.
 *
 * The company is the linked medicine's manufacturer, read from the
 * medicines prop — the bring_again_items row stores no company, so
 * typed names group under "Unknown company" (last). No migration.
 *
 * Access mirrors RLS / server actions: anyone who can open POS
 * (pos.sell) or manage purchases can add; Brought tick, qty edit,
 * remove and create-purchase need purchases.manage (canManage),
 * so counter staff see the list and can add, but cannot clear it.
 * Create purchase is per company group: pick that company's
 * supplier, and only the group's linked medicines pre-fill the
 * existing /purchases/new form (prices 0, filled from the invoice).
 */
export function BringAgainBoard({
  initialItems,
  medicines,
  suppliers,
  canManage,
}: {
  initialItems: BringAgainItem[];
  /** The pharmacy's own medicines: manual-add search + company source. */
  medicines: Pick<
    MedicineRow,
    "id" | "brand_name" | "strength" | "generic_name" | "manufacturer"
  >[];
  suppliers: SupplierRow[];
  canManage: boolean;
}) {
  const { t, locale } = useLanguage();
  const p = t.purchases;
  const router = useRouter();
  const [items, setItems] = useState<BringAgainItem[]>(initialItems);
  const [query, setQuery] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualQty, setManualQty] = useState("");
  /** "" = all companies; otherwise the group key (lowercase company). */
  const [companyFilter, setCompanyFilter] = useState("");
  const [supplierByGroup, setSupplierByGroup] = useState<
    Record<string, string>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});

  const companyByMedicineId = useMemo(
    () =>
      new Map<string, string | null>(
        medicines.map((medicine) => [medicine.id, medicine.manufacturer]),
      ),
    [medicines],
  );
  // Qty drafts not yet blurred still count toward purchase lines.
  const effectiveItems = useMemo(
    () =>
      items.map((item) => {
        const draft = qtyDrafts[item.id];
        if (draft === undefined) return item;
        const qty = Number(draft);
        return {
          ...item,
          qtyNote:
            Number.isInteger(qty) && qty > 0 ? qty : null,
        };
      }),
    [items, qtyDrafts],
  );
  const groups = useMemo(
    () => groupBringAgainByCompany(effectiveItems, companyByMedicineId),
    [effectiveItems, companyByMedicineId],
  );
  const visibleGroups =
    companyFilter === ""
      ? groups
      : groups.filter(
          (group) => (group.company?.toLowerCase() ?? "") === companyFilter,
        );

  const pendingKeys = useMemo(
    () => new Set(items.map((item) => bringAgainKey(item))),
    [items],
  );
  const searchResults = useMemo(() => {
    const term = query.trim();
    if (term.length < 2) return [];
    return medicines
      .filter((medicine) =>
        medicineMatchesQuery(
          [
            medicine.brand_name,
            medicine.generic_name,
            medicine.strength,
            medicine.manufacturer,
          ],
          term,
        ),
      )
      .slice(0, 6);
  }, [medicines, query]);

  function applyAdded(result: {
    alreadyAdded?: boolean;
    item?: BringAgainItem;
  }) {
    if (result.alreadyAdded) {
      toast.info(t.pos.bringAgainAlready);
    } else if (result.item) {
      const added = result.item;
      setItems((prev) => sortBringAgain([...prev, added]));
      toast.success(t.pos.bringAgainAdded);
    }
  }

  async function addMedicine(medicine: (typeof medicines)[number]) {
    const name = medicineDisplayName(medicine.brand_name, medicine.strength);
    if (
      pendingKeys.has(
        bringAgainKey({ medicineId: medicine.id, medicineName: name }),
      )
    ) {
      toast.info(t.pos.bringAgainAlready);
      return;
    }
    setBusyId(medicine.id);
    const result = await addBringAgain({
      medicineId: medicine.id,
      medicineName: name,
    });
    setBusyId(null);
    if (!result.ok) {
      toast.error(p.bringAgainAddFailed);
      return;
    }
    applyAdded(result);
    setQuery("");
  }

  async function addManual() {
    const name = manualName.trim();
    if (name === "") return;
    const qty = manualQty.trim() === "" ? null : Number(manualQty);
    if (qty !== null && (!Number.isInteger(qty) || qty <= 0)) return;
    setBusyId("manual");
    const result = await addBringAgain({ medicineName: name, qtyNote: qty });
    setBusyId(null);
    if (!result.ok) {
      toast.error(p.bringAgainAddFailed);
      return;
    }
    applyAdded(result);
    setManualName("");
    setManualQty("");
  }

  async function markBrought(item: BringAgainItem) {
    setBusyId(item.id);
    const result = await markBroughtBringAgain(item.id);
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setItems((prev) => prev.filter((row) => row.id !== item.id));
    toast.success(p.bringAgainBroughtDone);
  }

  async function remove(item: BringAgainItem) {
    setBusyId(item.id);
    const result = await removeBringAgain(item.id);
    setBusyId(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setItems((prev) => prev.filter((row) => row.id !== item.id));
    toast.success(p.bringAgainRemoved);
  }

  async function saveQty(item: BringAgainItem) {
    const draft = qtyDrafts[item.id];
    if (draft === undefined) return;
    const qty = draft.trim() === "" ? null : Number(draft);
    if (qty === item.qtyNote) return;
    if (qty !== null && (!Number.isInteger(qty) || qty <= 0)) {
      setQtyDrafts((prev) => ({
        ...prev,
        [item.id]: item.qtyNote?.toString() ?? "",
      }));
      return;
    }
    const result = await updateBringAgainQty(item.id, qty);
    if (!result.ok) {
      toast.error(result.error);
      setQtyDrafts((prev) => ({
        ...prev,
        [item.id]: item.qtyNote?.toString() ?? "",
      }));
      return;
    }
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, qtyNote: qty } : row)),
    );
  }

  function createPurchase(groupKey: string, groupItems: BringAgainItem[]) {
    const supplierId = supplierByGroup[groupKey] ?? "";
    const lines = bringAgainPurchaseLines(groupItems);
    if (supplierId === "" || lines.length === 0) return;
    const params = new URLSearchParams({
      supplier: supplierId,
      items: JSON.stringify(lines),
    });
    router.push(`/purchases/new?${params.toString()}`);
  }

  return (
    <div className="space-y-4">
      {/* Add: search own medicines, or write a name by hand. */}
      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={p.bringAgainAddPlaceholder}
              className="h-11 pl-9"
              autoComplete="off"
              aria-label={p.bringAgainAddPlaceholder}
            />
          </div>
          {searchResults.length > 0 ? (
            <ul className="mt-2 divide-y rounded-xl border">
              {searchResults.map((medicine) => {
                const name = medicineDisplayName(
                  medicine.brand_name,
                  medicine.strength,
                );
                const already = pendingKeys.has(
                  bringAgainKey({ medicineId: medicine.id, medicineName: name }),
                );
                const sub = [medicine.generic_name, medicine.manufacturer]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li
                    key={medicine.id}
                    className="flex min-w-0 items-center gap-2 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {name}
                      </span>
                      {sub ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {sub}
                        </span>
                      ) : null}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-8 shrink-0 px-2 text-xs"
                      disabled={already || busyId === medicine.id}
                      onClick={() => void addMedicine(medicine)}
                    >
                      {already ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="size-3.5" aria-hidden="true" />
                      )}{" "}
                      {already ? p.bringAgainTitle : p.bringAgainAdd}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
            <span className="flex min-w-0 flex-1 basis-52 flex-col gap-1.5">
              <Label htmlFor="bring-again-manual-name">
                {p.bringAgainManualLabel}
              </Label>
              <Input
                id="bring-again-manual-name"
                value={manualName}
                onChange={(event) => setManualName(event.target.value)}
                placeholder={p.bringAgainManualPlaceholder}
                className="h-10"
                autoComplete="off"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addManual();
                  }
                }}
              />
            </span>
            <span className="flex flex-col gap-1.5">
              <Label htmlFor="bring-again-manual-qty">
                {p.bringAgainQty}
              </Label>
              <Input
                id="bring-again-manual-qty"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                className="h-10 w-20"
                value={manualQty}
                onChange={(event) => setManualQty(event.target.value)}
              />
            </span>
            <Button
              type="button"
              className="h-10 shrink-0"
              disabled={manualName.trim() === "" || busyId === "manual"}
              onClick={() => void addManual()}
            >
              <Plus className="size-4" aria-hidden="true" /> {p.bringAgainAdd}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Company filter chips. */}
      {groups.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCompanyFilter("")}
            aria-pressed={companyFilter === ""}
            className={
              companyFilter === ""
                ? "rounded-full bg-brand-700 px-3 py-1.5 text-xs font-medium text-white"
                : "rounded-full border border-brand-200 bg-background px-3 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50 dark:border-brand-800 dark:text-brand-300 dark:hover:bg-brand-950"
            }
          >
            {p.bringAgainAllCompanies} ({items.length})
          </button>
          {groups.map((group) => {
            const key = group.company?.toLowerCase() ?? "";
            const active = companyFilter === key;
            return (
              <button
                key={key || "unknown"}
                type="button"
                onClick={() => setCompanyFilter(active ? "" : key)}
                aria-pressed={active}
                className={
                  active
                    ? "rounded-full bg-brand-700 px-3 py-1.5 text-xs font-medium text-white"
                    : "rounded-full border border-brand-200 bg-background px-3 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50 dark:border-brand-800 dark:text-brand-300 dark:hover:bg-brand-950"
                }
              >
                {group.company ?? p.bringAgainUnknownCompany} (
                {group.items.length})
              </button>
            );
          })}
        </div>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            {p.bringAgainEmpty}
          </CardContent>
        </Card>
      ) : (
        visibleGroups.map((group) => {
          const groupKey = group.company?.toLowerCase() ?? "";
          const groupItems = group.items.map((row) => row.item);
          const lines = bringAgainPurchaseLines(groupItems);
          const typedCount = groupItems.filter(
            (item) => item.medicineId === null,
          ).length;
          const supplierId = supplierByGroup[groupKey] ?? "";
          return (
            <Card key={groupKey || "unknown"}>
              <CardContent className="p-4">
                <h2 className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
                  {group.company ?? p.bringAgainUnknownCompany}
                  <span className="text-xs font-normal text-muted-foreground">
                    {p.bringAgainCompanyCount.replace(
                      "{count}",
                      String(group.items.length),
                    )}
                  </span>
                </h2>
                <ul className="mt-1 divide-y">
                  {group.items.map(({ item, serial }) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2.5"
                    >
                      <span
                        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                        aria-label={`${p.bringAgainSerial} ${serial}`}
                      >
                        {serial}
                      </span>
                      <span className="min-w-0 flex-1 basis-36">
                        <span className="block break-words text-sm font-medium leading-tight">
                          {item.medicineName}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {p.bringAgainAddedOn.replace(
                            "{date}",
                            formatDateBD(item.createdAt, locale),
                          )}
                          {item.note ? ` · ${item.note}` : ""}
                        </span>
                      </span>
                      {canManage ? (
                        <>
                          <span className="flex items-center gap-1.5">
                            <Label
                              htmlFor={`bring-again-page-qty-${item.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              {p.bringAgainQty}
                            </Label>
                            <Input
                              id={`bring-again-page-qty-${item.id}`}
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              className="h-9 w-20"
                              value={
                                qtyDrafts[item.id] ??
                                item.qtyNote?.toString() ??
                                ""
                              }
                              onChange={(event) =>
                                setQtyDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: event.target.value,
                                }))
                              }
                              onBlur={() => void saveQty(item)}
                            />
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-9 shrink-0 px-2.5 text-xs"
                            disabled={busyId === item.id}
                            onClick={() => void markBrought(item)}
                          >
                            <Check className="size-4" aria-hidden="true" />{" "}
                            {p.bringAgainBrought}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-9 shrink-0 text-muted-foreground"
                            aria-label={`${p.bringAgainRemove}: ${item.medicineName}`}
                            disabled={busyId === item.id}
                            onClick={() => void remove(item)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </>
                      ) : item.qtyNote !== null ? (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {p.bringAgainQty}: {item.qtyNote}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>

                {canManage && lines.length > 0 ? (
                  <>
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
                      <span className="flex min-w-0 flex-1 basis-52 flex-col gap-1.5">
                        <Label htmlFor={`bring-again-supplier-${groupKey}`}>
                          {p.supplier}
                        </Label>
                        <PremiumSelect
                          id={`bring-again-supplier-${groupKey}`}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={supplierId}
                          onChange={(event) =>
                            setSupplierByGroup((prev) => ({
                              ...prev,
                              [groupKey]: event.target.value,
                            }))
                          }
                        >
                          <option value="">{p.selectSupplier}</option>
                          {suppliers.map((supplier) => (
                            <option key={supplier.id} value={supplier.id}>
                              {supplier.name}
                            </option>
                          ))}
                        </PremiumSelect>
                      </span>
                      <Button
                        type="button"
                        className="h-10 shrink-0"
                        disabled={supplierId === ""}
                        onClick={() => createPurchase(groupKey, groupItems)}
                      >
                        {p.bringAgainCreatePurchase}
                      </Button>
                    </div>
                    {supplierId === "" ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {p.restockChooseSupplier}
                      </p>
                    ) : null}
                  </>
                ) : null}
                {typedCount > 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.bringAgainTypedNote}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          );
        })
      )}

      {!canManage && items.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {p.bringAgainManageNote}
        </p>
      ) : null}
    </div>
  );
}
