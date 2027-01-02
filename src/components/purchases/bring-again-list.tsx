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
 * "Bring again / আবার আনতে হবে" section at the top of the Restock
 * planner (owner request 2027-01-01). POS staff add finished/low
 * medicines with one tap; here whoever manages purchases ticks them
 * Brought, removes mistakes, sets an optional qty note, adds by hand
 * from the pharmacy's own medicines, and turns the list into a
 * purchase draft through the existing /purchases/new pre-fill
 * (supplier picked here; batch/expiry/prices filled in there, when
 * the goods arrive — the list never invents them).
 */
export function BringAgainList({
  initialItems,
  medicines,
  suppliers,
}: {
  initialItems: BringAgainItem[];
  /** The pharmacy's own medicines, for the manual-add search. */
  medicines: Pick<
    MedicineRow,
    "id" | "brand_name" | "strength" | "generic_name" | "manufacturer"
  >[];
  suppliers: SupplierRow[];
}) {
  const { t, locale } = useLanguage();
  const p = t.purchases;
  const router = useRouter();
  const [items, setItems] = useState<BringAgainItem[]>(initialItems);
  const [query, setQuery] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});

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

  const typedCount = items.filter((item) => item.medicineId === null).length;
  // Qty drafts the owner typed but has not blurred yet still count
  // toward the purchase draft quantity.
  const lines = bringAgainPurchaseLines(
    items.map((item) => {
      const draft = qtyDrafts[item.id];
      const qty = draft === undefined ? item.qtyNote : Number(draft);
      return {
        ...item,
        qtyNote:
          qty !== null && Number.isInteger(qty) && qty > 0 ? qty : null,
      };
    }),
  );
  const canCreatePurchase = supplierId !== "" && lines.length > 0;

  async function addMedicine(medicine: (typeof medicines)[number]) {
    const name = medicineDisplayName(medicine.brand_name, medicine.strength);
    if (pendingKeys.has(bringAgainKey({ medicineId: medicine.id, medicineName: name }))) {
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
    if (result.alreadyAdded) {
      toast.info(t.pos.bringAgainAlready);
    } else if (result.item) {
      setItems((prev) => sortBringAgain([...prev, result.item as BringAgainItem]));
      toast.success(t.pos.bringAgainAdded);
    }
    setQuery("");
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
      setQtyDrafts((prev) => ({ ...prev, [item.id]: item.qtyNote?.toString() ?? "" }));
      return;
    }
    const result = await updateBringAgainQty(item.id, qty);
    if (!result.ok) {
      toast.error(result.error);
      setQtyDrafts((prev) => ({ ...prev, [item.id]: item.qtyNote?.toString() ?? "" }));
      return;
    }
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, qtyNote: qty } : row)),
    );
  }

  function createPurchase() {
    if (!canCreatePurchase) return;
    const params = new URLSearchParams({
      supplier: supplierId,
      items: JSON.stringify(lines),
    });
    router.push(`/purchases/new?${params.toString()}`);
  }

  return (
    <Card className="mb-4">
      <CardContent className="p-4">
        <h2 className="text-base font-semibold">{p.bringAgainTitle}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {p.bringAgainDesc}
        </p>

        {/* Manual add: search the pharmacy's own medicines. */}
        <div className="relative mt-3 max-w-md">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={p.bringAgainAddPlaceholder}
            className="pl-9"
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
              return (
                <li
                  key={medicine.id}
                  className="flex min-w-0 items-center gap-2 px-3 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {name}
                    </span>
                    {medicine.generic_name ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {medicine.generic_name}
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

        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {p.bringAgainEmpty}
          </p>
        ) : (
          <>
            <ul className="mt-3 divide-y">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2.5"
                >
                  <span className="min-w-0 flex-1 basis-40">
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
                  <span className="flex items-center gap-1.5">
                    <Label
                      htmlFor={`bring-again-qty-${item.id}`}
                      className="text-xs text-muted-foreground"
                    >
                      {p.bringAgainQty}
                    </Label>
                    <Input
                      id={`bring-again-qty-${item.id}`}
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      className="h-9 w-20"
                      value={qtyDrafts[item.id] ?? item.qtyNote?.toString() ?? ""}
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
                </li>
              ))}
            </ul>

            <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
              <span className="flex min-w-0 flex-1 basis-52 flex-col gap-1.5">
                <Label htmlFor="bring-again-supplier">{p.supplier}</Label>
                <PremiumSelect
                  id="bring-again-supplier"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={supplierId}
                  onChange={(event) => setSupplierId(event.target.value)}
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
                disabled={!canCreatePurchase}
                onClick={createPurchase}
              >
                {p.bringAgainCreatePurchase}
              </Button>
            </div>
            {!supplierId && lines.length > 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {p.restockChooseSupplier}
              </p>
            ) : null}
            {typedCount > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {p.bringAgainTypedNote}
              </p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
