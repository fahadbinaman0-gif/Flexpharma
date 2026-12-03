"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert, Minus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PosMedicineEditDialog } from "@/components/sales/pos-medicine-edit-dialog";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { medicineMatchesQuery, medicineSearchRank } from "@/lib/search";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  paymentMethodSchema,
  saleLineTotal,
  saleSchema,
  type SaleFormValues,
} from "@/lib/validation/sales";
import { createSaleAction } from "@/lib/server/sale-actions";
import { searchCustomersAction } from "@/lib/server/customer-actions";
import type { BranchRow } from "@/lib/supabase/database.types";
import type { SellableMedicine } from "@/lib/server/sales";

type PickedCustomer = { id: string; name: string; phone: string | null };

const PAYMENT_METHODS = paymentMethodSchema.options;

/**
 * POS screen (Phase 5, redesigned in R2 from the reference POS):
 * search or scan a barcode, see the FEFO batch behind each price,
 * add to the cart, take full payment and complete the sale. The
 * prices shown are the FEFO batch prices for display only — the
 * database RPC re-derives every price and total at the sale, so the
 * browser never decides what is charged.
 *
 * Cash sales ask for the cash received and show the change to give
 * back. Non-cash sales ask for the amount received now. When a
 * customer is picked, the sale may take less than the total — the
 * rest is that customer's due (baki). Walk-in sales still need full
 * payment. The idempotency key is created once per screen mount, so
 * a double-tap on "Complete sale" returns the same sale instead of
 * selling twice.
 *
 * Shortcuts: "/" focuses the search, Ctrl+Enter (or Cmd+Enter)
 * completes the sale. F12 is deliberately NOT used — browsers open
 * their developer tools on F12, so it cannot be a reliable shortcut.
 */
export function PosScreen({
  branches,
  sellable,
  canAddMedicine,
  canEditMedicine,
  canEditPrices,
}: {
  branches: BranchRow[];
  sellable: SellableMedicine[];
  /** The Owner's Medicines switch for this role: only then does the
   * Add medicine button show — otherwise the catalog would open with
   * no way to add. */
  canAddMedicine?: boolean;
  /** The Owner's Medicines switch for this role: only then does the
   * pencil button beside a medicine show its details for editing. */
  canEditMedicine?: boolean;
  /** The Owner's Inventory switch for this role: only then does the
   * edit dialog show the batch prices. */
  canEditPrices?: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [query, setQuery] = useState("");
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseQuery, setBrowseQuery] = useState("");
  const [editingMedicine, setEditingMedicine] = useState<SellableMedicine | null>(null);
  // Amount received now, for every payment method. Empty means 0.
  const [receivedStr, setReceivedStr] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<PickedCustomer[]>([]);
  const [pickedCustomer, setPickedCustomer] = useState<PickedCustomer | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const priceByMedicine = useMemo(() => {
    const map = new Map<string, SellableMedicine>();
    for (const entry of sellable) map.set(entry.medicine.id, entry);
    return map;
  }, [sellable]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SaleFormValues>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      branchId: branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      items: [],
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 0,
      customerName: "",
      customerPhone: "",
      customerId: "",
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" });
  // Stable reference: the `?? []` fallback would otherwise give the
  // totals useMemo a new array identity on every render.
  const items = useMemo(() => watchedItems ?? [], [watchedItems]);
  const discountRaw = useWatch({ control, name: "discount" });
  const discount = Number(discountRaw ?? 0);
  const paymentMethod = useWatch({ control, name: "paymentMethod" });

  // One search for the counter, used by the quick results under the
  // box and by the Browse medicine dialog: every word must appear
  // somewhere across brand / generic / strength / dosage /
  // manufacturer / barcode, and the exact brand comes first — so
  // "napa" offers Napa before Anapain, and Enter (which adds
  // matches[0]) adds Napa, not a look-alike. With no term the list
  // is the whole stocked range in brand order.
  function searchSellable(term: string): SellableMedicine[] {
    const trimmed = term.trim();
    const ranked =
      trimmed === ""
        ? [...sellable].sort((a, b) =>
            a.medicine.brand_name.localeCompare(b.medicine.brand_name),
          )
        : sellable
            .filter((entry) => {
              const m = entry.medicine;
              return medicineMatchesQuery(
                [
                  m.brand_name,
                  m.generic_name,
                  m.strength,
                  m.dosage_form,
                  m.manufacturer,
                  m.barcode,
                ],
                trimmed,
              );
            })
            .sort((a, b) => {
              const rank =
                medicineSearchRank(
                  a.medicine.brand_name,
                  a.medicine.generic_name,
                  trimmed,
                ) -
                medicineSearchRank(
                  b.medicine.brand_name,
                  b.medicine.generic_name,
                  trimmed,
                );
              return rank !== 0
                ? rank
                : a.medicine.brand_name.localeCompare(b.medicine.brand_name);
            });
    return ranked;
  }

  const matches = useMemo(() => {
    // With no query the quick list keeps the old order (first 8 as
    // loaded); with a query it is the ranked search.
    if (!query.trim()) return sellable.slice(0, 8);
    return searchSellable(query).slice(0, 8);
  }, [query, sellable]);

  const browseMatches = useMemo(
    () => searchSellable(browseQuery),
    [browseQuery, sellable],
  );

  const subtotal = useMemo(() => {
    let total = 0;
    for (const item of items) {
      const entry = priceByMedicine.get(item.medicineId);
      if (!entry) continue;
      total += saleLineTotal(Number(item.quantity), entry.unitPrice);
    }
    return Math.round(total * 100) / 100;
  }, [items, priceByMedicine]);
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  // Amount received now is counter guidance plus the sale's paid
  // amount: the sale records min(received, total) as paid. Cash over
  // the total comes back as change. Without a picked customer the
  // received amount must cover the total (walk-in = full payment);
  // with a customer, the rest becomes that customer's due (baki).
  const received = Number(receivedStr) || 0;
  const paid = Math.min(received, total);
  const due = Math.max(0, Math.round((total - paid) * 100) / 100);
  const change = Math.max(0, Math.round((received - total) * 100) / 100);
  const canComplete =
    fields.length > 0 &&
    total > 0 &&
    (received >= total || pickedCustomer !== null) &&
    (paymentMethod === "cash" || received <= total);

  function batchLine(entry: SellableMedicine): string | null {
    if (!entry.fefoBatch) return null;
    return t.pos.batchLine
      .replace("{batch}", entry.fefoBatch.batchNo)
      .replace("{date}", formatDateBD(entry.fefoBatch.expiryDate));
  }

  function addToCart(entry: SellableMedicine) {
    const index = items.findIndex((i) => i.medicineId === entry.medicine.id);
    if (index >= 0) {
      const current = Number(items[index].quantity);
      if (current < entry.availableQty) {
        update(index, { medicineId: entry.medicine.id, quantity: current + 1 });
      }
      return;
    }
    append({ medicineId: entry.medicine.id, quantity: 1 });
  }

  function addMedicine(entry: SellableMedicine) {
    addToCart(entry);
    setQuery("");
  }

  function changeQty(index: number, delta: number) {
    const item = items[index];
    const entry = priceByMedicine.get(item.medicineId);
    if (!entry) return;
    const next = Number(item.quantity) + delta;
    if (next <= 0) {
      remove(index);
      return;
    }
    if (next > entry.availableQty) return;
    update(index, { medicineId: item.medicineId, quantity: next });
  }

  function pickMethod(method: (typeof PAYMENT_METHODS)[number]) {
    setValue("paymentMethod", method);
    // Non-cash defaults to the full amount; cash starts empty so the
    // cashier types what the customer hands over.
    setReceivedStr(method === "cash" ? "" : String(total));
  }

  // Customer search for the picker: type a name or phone, pick a
  // row. The picked customer's name/phone fill the card and the sale
  // is linked to them — partial payment then becomes their due.
  // Short queries clear the list from the input handler, not here:
  // setState inside an effect body is a cascading render.
  useEffect(() => {
    const term = customerQuery.trim();
    if (term.length < 2) return;
    const handle = setTimeout(async () => {
      setCustomerResults(await searchCustomersAction(term));
    }, 300);
    return () => clearTimeout(handle);
  }, [customerQuery]);

  function pickCustomer(customer: PickedCustomer) {
    setPickedCustomer(customer);
    setValue("customerId", customer.id);
    setValue("customerName", customer.name);
    setValue("customerPhone", customer.phone ?? "");
    setCustomerQuery("");
    setCustomerResults([]);
  }

  function clearCustomer() {
    setPickedCustomer(null);
    setValue("customerId", "");
    setValue("customerName", "");
    setValue("customerPhone", "");
  }

  // Enter in the search box adds a medicine: an exact barcode match
  // wins (that is what a barcode scanner sends), otherwise the first
  // match. Typing a barcode and pressing Enter is the scanner flow.
  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const term = query.trim().toLowerCase();
    if (!term) return;
    const exact = sellable.find(
      (entry) => (entry.medicine.barcode ?? "").toLowerCase() === term,
    );
    if (exact) {
      addMedicine(exact);
      return;
    }
    if (matches.length > 0) addMedicine(matches[0]);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const onSubmit = (values: SaleFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("branchId", values.branchId);
      formData.set("items", JSON.stringify(values.items));
      formData.set("discount", String(values.discount));
      formData.set("paymentMethod", values.paymentMethod);
      formData.set("paidAmount", String(paid));
      formData.set("customerName", values.customerName ?? "");
      formData.set("customerPhone", values.customerPhone ?? "");
      formData.set("customerId", values.customerId ?? "");
      formData.set("idempotencyKey", idempotencyKey);
      const result = await createSaleAction(formData);
      if (!result.ok) setError(result.error);
    });
  };

  // The edit dialog renders beside the sale form, not inside it:
  // a form cannot live inside another form.
  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-4 lg:grid-cols-5"
      >
      <input type="hidden" {...register("customerId")} />
      <div className="space-y-4 lg:col-span-3">
        <Card>
          <CardContent className="space-y-3 pt-6">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="pos-search">{t.pos.searchLabel}</Label>
              <span className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setBrowseOpen(true)}
                >
                  {t.pos.browseMedicine}
                </Button>
                {canAddMedicine ? (
                  <Button type="button" variant="secondary" size="sm" asChild>
                    <Link href="/medicines/catalog">
                      {t.inventory.addMedicine}
                    </Link>
                  </Button>
                ) : null}
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                id="pos-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKeyDown}
                placeholder="Paracetamol, Amoxicillin, barcode…"
                className="pl-9"
                autoComplete="off"
              />
            </div>
            <p className="text-xs text-muted-foreground">{t.pos.shortcutHint}</p>
            {matches.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.pos.noMatch}</p>
            ) : (
              <ul className="divide-y">
                {matches.map((entry) => (
                  <li key={entry.medicine.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => addMedicine(entry)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50 active:scale-[0.99] active:bg-brand-100 touch-manipulation"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {entry.medicine.brand_name}
                          {entry.medicine.strength ? ` ${entry.medicine.strength}` : ""}
                          {entry.medicine.dosage_form ? ` · ${entry.medicine.dosage_form}` : ""}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t.pos.inStock.replace(
                            "{n}",
                            String(entry.availableQty),
                          )}
                          {batchLine(entry) ? ` · ${batchLine(entry)}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium">{formatBDT(entry.unitPrice)}</span>
                    </button>
                    {canEditMedicine || canEditPrices ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${t.inventory.editMedicine}: ${entry.medicine.brand_name}`}
                        onClick={() => setEditingMedicine(entry)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {browseOpen ? (
              <div
                className="fixed inset-0 z-50"
                role="dialog"
                aria-modal="true"
                aria-label={t.pos.browseMedicine}
              >
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setBrowseOpen(false)}
                  className="absolute inset-0 cursor-default bg-black/40"
                />
                <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[80vh] max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-lg">
                  <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                    <h2 className="text-base font-semibold">
                      {t.pos.browseMedicine}
                    </h2>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setBrowseOpen(false)}
                    >
                      {t.pos.browseMedicineDone}
                    </Button>
                  </div>
                  <div className="border-b px-4 py-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={browseQuery}
                        onChange={(e) => setBrowseQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        placeholder={t.pos.browseMedicinePlaceholder}
                        className="pl-9"
                        autoComplete="off"
                        autoFocus
                      />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t.pos.browseMedicineHint}
                    </p>
                  </div>
                  <ul className="flex-1 divide-y overflow-y-auto px-4">
                    {browseMatches.length === 0 ? (
                      <li className="py-4 text-sm text-muted-foreground">
                        {t.pos.browseMedicineEmpty}
                      </li>
                    ) : (
                      browseMatches.map((entry) => {
                        const inCart = items.find(
                          (i) => i.medicineId === entry.medicine.id,
                        );
                        return (
                          <li key={entry.medicine.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => addToCart(entry)}
                              className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50 active:scale-[0.99] active:bg-brand-100 touch-manipulation"
                            >
                              <span className="min-w-0">
                                <span className="block text-sm font-medium">
                                  {entry.medicine.brand_name}
                                  {entry.medicine.strength
                                    ? ` ${entry.medicine.strength}`
                                    : ""}
                                  {entry.medicine.dosage_form
                                    ? ` · ${entry.medicine.dosage_form}`
                                    : ""}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  {t.pos.inStock.replace(
                                    "{n}",
                                    String(entry.availableQty),
                                  )}
                                  {batchLine(entry)
                                    ? ` · ${batchLine(entry)}`
                                    : ""}
                                  {inCart
                                    ? ` · ${t.pos.inCart.replace("{n}", String(inCart.quantity))}`
                                    : ""}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {inCart ? (
                                  <Check
                                    className="size-4 text-brand-700"
                                    aria-hidden="true"
                                  />
                                ) : null}
                                <span className="text-sm font-medium">
                                  {formatBDT(entry.unitPrice)}
                                </span>
                              </span>
                            </button>
                            {canEditMedicine || canEditPrices ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`${t.inventory.editMedicine}: ${entry.medicine.brand_name}`}
                                onClick={() => setEditingMedicine(entry)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            ) : null}
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-3 text-sm font-medium">{t.pos.cart}</h2>
            {fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.pos.cartEmpty}</p>
            ) : (
              <ul className="divide-y">
                {fields.map((field, index) => {
                  const entry = priceByMedicine.get(field.medicineId);
                  if (!entry) return null;
                  const item = items[index];
                  return (
                    <li key={field.id} className="flex items-center gap-2 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {entry.medicine.brand_name}
                          {entry.medicine.strength ? ` ${entry.medicine.strength}` : ""}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatBDT(entry.unitPrice)} {t.pos.each} ·{" "}
                          {t.pos.inStock.replace(
                            "{n}",
                            String(entry.availableQty),
                          )}
                          {batchLine(entry) ? ` · ${batchLine(entry)}` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label={t.pos.decreaseQty}
                          onClick={() => changeQty(index, -1)}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">
                          {item?.quantity ?? 1}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label={t.pos.increaseQty}
                          onClick={() => changeQty(index, 1)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </span>
                      <span className="w-20 text-right text-sm font-medium">
                        {formatBDT(saleLineTotal(Number(item?.quantity ?? 1), entry.unitPrice))}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t.pos.removeFromCart}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {errors.items ? (
              <p className="mt-2 text-sm text-destructive">{errors.items.message}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <h2 className="text-sm font-medium">{t.pos.customer}</h2>
            {pickedCustomer ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-brand-50 px-3 py-2 text-sm">
                <span>
                  <span className="block font-medium">{pickedCustomer.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {pickedCustomer.phone ?? t.pos.walkIn}
                  </span>
                </span>
                <Button type="button" variant="secondary" size="sm" onClick={clearCustomer}>
                  {t.pos.clearCustomer}
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Label htmlFor="pos-customer-search">{t.pos.pickCustomer}</Label>
                <Input
                  id="pos-customer-search"
                  value={customerQuery}
                  onChange={(e) => {
                    setCustomerQuery(e.target.value);
                    if (e.target.value.trim().length < 2) setCustomerResults([]);
                  }}
                  placeholder={t.pos.customerSearchPlaceholder}
                  className="mt-1"
                  autoComplete="off"
                />
                {customerResults.length > 0 ? (
                  <ul className="absolute z-10 mt-1 w-full divide-y rounded-md border bg-background shadow">
                    {customerResults.map((customer) => (
                      <li key={customer.id}>
                        <button
                          type="button"
                          onClick={() => pickCustomer(customer)}
                          className="block w-full px-3 py-2 text-left text-sm hover:bg-muted/50"
                        >
                          <span className="block font-medium">{customer.name}</span>
                          {customer.phone ? (
                            <span className="block text-xs text-muted-foreground">
                              {customer.phone}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="pos-customer-name">{t.pos.customerName}</Label>
                <Input
                  id="pos-customer-name"
                  {...register("customerName")}
                  autoComplete="off"
                  disabled={pickedCustomer !== null}
                />
              </div>
              <div>
                <Label htmlFor="pos-customer-phone">{t.pos.customerPhone}</Label>
                <Input
                  id="pos-customer-phone"
                  {...register("customerPhone")}
                  autoComplete="off"
                  disabled={pickedCustomer !== null}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="pos-branch">{t.inventory.branch}</Label>
              <select
                id="pos-branch"
                {...register("branchId")}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div>
              <Label htmlFor="pos-discount">{t.pos.discount}</Label>
              <Input
                id="pos-discount"
                type="number"
                min="0"
                step="0.01"
                {...register("discount")}
              />
              {errors.discount ? (
                <p className="mt-1 text-sm text-destructive">{errors.discount.message}</p>
              ) : null}
            </div>

            <div>
              <Label>{t.pos.paymentMethod}</Label>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => pickMethod(method)}
                    className={
                      paymentMethod === method
                        ? "rounded-md border border-brand-700 bg-brand-700 px-2 py-2 text-sm font-medium text-white"
                        : "rounded-md border px-2 py-2 text-sm hover:bg-muted/50"
                    }
                  >
                    {t.purchases[method]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="pos-received">
                {paymentMethod === "cash" ? t.pos.cashReceived : t.pos.amountReceived}
              </Label>
              <Input
                id="pos-received"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={receivedStr}
                onChange={(e) => setReceivedStr(e.target.value)}
                autoComplete="off"
              />
              {pickedCustomer === null && received < total ? (
                <p className="mt-1 text-sm text-destructive">{t.pos.receivedShort}</p>
              ) : paymentMethod !== "cash" && received > total ? (
                <p className="mt-1 text-sm text-destructive">{t.pos.receivedOver}</p>
              ) : null}
            </div>

            <dl className="space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.subtotal}</dt>
                <dd className="font-medium">{formatBDT(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.discountLine}</dt>
                <dd className="font-medium">− {formatBDT(discount)}</dd>
              </div>
              <div className="flex justify-between text-base font-bold">
                <dt>{t.pos.totalToPay}</dt>
                <dd>{formatBDT(total)}</dd>
              </div>
              {pickedCustomer !== null && due > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    {t.customers.due} · {pickedCustomer.name}
                  </dt>
                  <dd className="font-medium">{formatBDT(due)}</dd>
                </div>
              ) : null}
              {paymentMethod === "cash" && received > total ? (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">{t.pos.change}</dt>
                  <dd className="font-medium">{formatBDT(change)}</dd>
                </div>
              ) : null}
            </dl>

            {error ? (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              className="w-full"
              disabled={isPending || !canComplete}
            >
              {isPending ? t.pos.completingSale : `${t.pos.completeSale} · ${formatBDT(total)}`}
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t.pos.fullPaymentNote}
            </p>
          </CardContent>
        </Card>
      </div>
      </form>
      {editingMedicine ? (
        <PosMedicineEditDialog
          key={editingMedicine.medicine.id}
          medicine={editingMedicine.medicine}
          canEditMedicine={canEditMedicine}
          canEditPrices={canEditPrices}
          onClose={() => setEditingMedicine(null)}
          onSaved={() => {
            setEditingMedicine(null);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
