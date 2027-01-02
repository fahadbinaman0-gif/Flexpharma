"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { formatBDT } from "@/lib/money";
import {
  restockDraftCost,
  restockLineCost,
  type RestockSupplierGroup,
} from "@/lib/restock";
import type { SupplierRow } from "@/lib/supabase/database.types";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Restock planner (client). One card per supplier draft: the owner
 * adjusts quantities, sets an optional budget, sees the estimated
 * cost, and turns the draft into a real purchase through the existing
 * purchase form — the button opens /purchases/new with the supplier
 * and the chosen lines pre-filled (batch number and expiry are still
 * filled in there, when the goods arrive). Nothing is created from
 * this screen itself, so no stock or purchase exists until the owner
 * submits the purchase form.
 *
 * Mobile: the table hides below md and each item becomes a card,
 * like the other list pages.
 */
export function RestockPlanner({
  groups,
  suppliers,
  canViewCost,
}: {
  groups: RestockSupplierGroup[];
  suppliers: SupplierRow[];
  /** Cost visibility (Feature 8, owner only): without it the unit
  price, line totals, estimated cost and budget comparison are all
  hidden — the plan still suggests quantities, and the purchase
  form it opens gets a 0 price to fill in from the invoice. */
  canViewCost?: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const p = t.purchases;
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      groups.flatMap((group) =>
        group.items.map((item) => [item.medicineId, item.suggestedQty]),
      ),
    ),
  );
  const [budgets, setBudgets] = useState<Record<string, string>>({});
  const [unassignedSupplier, setUnassignedSupplier] = useState("");

  const qtyOf = (medicineId: string, suggested: number): number =>
    quantities[medicineId] ?? suggested;

  const createPurchase = (group: RestockSupplierGroup) => {
    const supplierId = group.supplierId ?? unassignedSupplier;
    if (!supplierId) return;
    const items = group.items
      .filter((item) => qtyOf(item.medicineId, item.suggestedQty) > 0)
      .map((item) => ({
        medicineId: item.medicineId,
        quantity: qtyOf(item.medicineId, item.suggestedQty),
        purchasePrice: item.purchasePrice,
        sellingPrice: item.sellingPrice,
      }));
    if (items.length === 0) return;
    const params = new URLSearchParams({
      supplier: supplierId,
      items: JSON.stringify(items),
    });
    router.push(`/purchases/new?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const key = group.supplierId ?? "unassigned";
        const supplierId = group.supplierId ?? unassignedSupplier;
        const lines = group.items.map((item) => ({
          quantity: qtyOf(item.medicineId, item.suggestedQty),
          purchasePrice: item.purchasePrice,
        }));
        const estimatedCost = restockDraftCost(lines);
        const budgetRaw = budgets[key] ?? "";
        const budget = Number(budgetRaw);
        const hasBudget = budgetRaw.trim() !== "" && Number.isFinite(budget) && budget > 0;
        const overBudget = hasBudget && estimatedCost > budget;
        const hasQty = lines.some((line) => line.quantity > 0);
        const canCreate = Boolean(supplierId) && hasQty;
        const hint = !supplierId
          ? p.restockChooseSupplier
          : !hasQty
            ? p.restockSetQuantity
            : null;
        return (
          <Card key={key}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">
                    {group.supplierName ?? p.restockNoSupplier}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {p.items}: {group.items.length}
                  </p>
                  {group.supplierId === null ? (
                    <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted-foreground">
                      {p.restockNoSupplierNote}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-2 sm:items-end">
                  {canViewCost ? (
                    <>
                      <p className="text-sm">
                        {p.restockEstimatedCost}:{" "}
                        <span className="font-semibold">
                          {formatBDT(estimatedCost)}
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Label htmlFor={`budget-${key}`} className="text-sm">
                          {p.restockBudget}
                        </Label>
                        <Input
                          id={`budget-${key}`}
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          className="w-32"
                          value={budgetRaw}
                          onChange={(event) =>
                            setBudgets((prev) => ({
                              ...prev,
                              [key]: event.target.value,
                            }))
                          }
                        />
                      </div>
                      {hasBudget ? (
                        <p
                          className={`text-sm ${overBudget ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground"}`}
                        >
                          {overBudget
                            ? p.restockOverBudget.replace(
                                "{amount}",
                                formatBDT(estimatedCost - budget),
                              )
                            : p.restockWithinBudget}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>

              {group.supplierId === null ? (
                <div className="mt-4 flex max-w-sm flex-col gap-2">
                  <Label htmlFor="unassigned-supplier">{p.supplier}</Label>
                  <PremiumSelect
                    id="unassigned-supplier"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={unassignedSupplier}
                    onChange={(event) =>
                      setUnassignedSupplier(event.target.value)
                    }
                  >
                    <option value="">{p.selectSupplier}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </PremiumSelect>
                </div>
              ) : null}

              {/* Desktop table */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t.inventory.medicine}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {p.restockOnHand}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {p.restockMinStock}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {p.restockSold30}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {p.restockSuggested}
                      </th>
                      {canViewCost ? (
                        <th scope="col" className="px-4 py-3 font-medium">
                          {p.restockUnitPrice}
                        </th>
                      ) : null}
                      <th scope="col" className="px-4 py-3 font-medium">
                        {p.restockOrderQty}
                      </th>
                      {canViewCost ? (
                        <th scope="col" className="px-4 py-3 text-right font-medium">
                          {p.total}
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((item) => {
                      const qty = qtyOf(item.medicineId, item.suggestedQty);
                      return (
                        <tr
                          key={item.medicineId}
                          className="border-b align-top last:border-0"
                        >
                          <td className="px-4 py-3">
                            <span className="font-medium">
                              {medicineDisplayName(item.brandName, item.strength)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {[item.genericName, item.dosageForm]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                            <span
                              className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${
                                item.onHand === 0
                                  ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                            >
                              {item.onHand === 0
                                ? p.restockOutOfStock
                                : p.restockLowStock}
                            </span>
                          </td>
                          <td className="px-4 py-3">{item.onHand}</td>
                          <td className="px-4 py-3">{item.minStock}</td>
                          <td className="px-4 py-3">
                            {item.unitsSold}
                            <span className="block max-w-44 text-xs leading-relaxed text-muted-foreground">
                              {item.basis === "sales"
                                ? p.restockHistoryNote
                                    .replace("{n}", String(item.unitsSold))
                                    .replace(
                                      "{rate}",
                                      item.dailyRate.toFixed(2),
                                    )
                                : p.restockNoHistory}
                            </span>
                          </td>
                          <td className="px-4 py-3">{item.suggestedQty}</td>
                          {canViewCost ? (
                            <td className="px-4 py-3">
                              {formatBDT(item.purchasePrice)}
                              <span className="block text-xs text-muted-foreground">
                                {item.priceSource === "batch"
                                  ? p.restockPriceBatch
                                  : item.priceSource === "catalog"
                                    ? p.restockPriceCatalog
                                    : p.restockPriceNone}
                              </span>
                            </td>
                          ) : null}
                          <td className="px-4 py-3">
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              inputMode="numeric"
                              className="w-20"
                              aria-label={`${p.restockOrderQty} — ${item.brandName}`}
                              value={qty}
                              onChange={(event) => {
                                const next = Math.floor(
                                  Number(event.target.value),
                                );
                                setQuantities((prev) => ({
                                  ...prev,
                                  [item.medicineId]:
                                    Number.isFinite(next) && next > 0
                                      ? next
                                      : 0,
                                }));
                              }}
                            />
                          </td>
                          {canViewCost ? (
                            <td className="px-4 py-3 text-right">
                              {formatBDT(restockLineCost(qty, item.purchasePrice))}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="mt-3 flex flex-col gap-2 md:hidden">
                {group.items.map((item) => {
                  const qty = qtyOf(item.medicineId, item.suggestedQty);
                  return (
                    <div
                      key={item.medicineId}
                      className="rounded-xl border border-brand-100 p-3.5 shadow-sm"
                    >
                      <p className="font-medium">
                        {medicineDisplayName(item.brandName, item.strength)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[item.genericName, item.dosageForm]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="mt-1">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${
                            item.onHand === 0
                              ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          }`}
                        >
                          {item.onHand === 0
                            ? p.restockOutOfStock
                            : p.restockLowStock}
                        </span>
                      </p>
                      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                        <dt className="text-muted-foreground">
                          {p.restockOnHand}
                        </dt>
                        <dd className="text-right">{item.onHand}</dd>
                        <dt className="text-muted-foreground">
                          {p.restockMinStock}
                        </dt>
                        <dd className="text-right">{item.minStock}</dd>
                        <dt className="text-muted-foreground">
                          {p.restockSold30}
                        </dt>
                        <dd className="text-right">{item.unitsSold}</dd>
                        <dt className="text-muted-foreground">
                          {p.restockSuggested}
                        </dt>
                        <dd className="text-right">{item.suggestedQty}</dd>
                        {canViewCost ? (
                          <>
                            <dt className="text-muted-foreground">
                              {p.restockUnitPrice}
                            </dt>
                            <dd className="text-right">
                              {formatBDT(item.purchasePrice)}{" "}
                              <span className="text-xs text-muted-foreground">
                                (
                                {item.priceSource === "batch"
                                  ? p.restockPriceBatch
                                  : item.priceSource === "catalog"
                                    ? p.restockPriceCatalog
                                    : p.restockPriceNone}
                                )
                              </span>
                            </dd>
                            <dt className="text-muted-foreground">
                              {p.total}
                            </dt>
                            <dd className="text-right font-medium">
                              {formatBDT(restockLineCost(qty, item.purchasePrice))}
                            </dd>
                          </>
                        ) : null}
                      </dl>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {item.basis === "sales"
                          ? p.restockHistoryNote
                              .replace("{n}", String(item.unitsSold))
                              .replace("{rate}", item.dailyRate.toFixed(2))
                          : p.restockNoHistory}
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <Label
                          htmlFor={`qty-${item.medicineId}`}
                          className="text-sm"
                        >
                          {p.restockOrderQty}
                        </Label>
                        <Input
                          id={`qty-${item.medicineId}`}
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          className="h-11 w-24 text-center text-base font-semibold"
                          value={qty}
                          onChange={(event) => {
                            const next = Math.floor(
                              Number(event.target.value),
                            );
                            setQuantities((prev) => ({
                              ...prev,
                              [item.medicineId]:
                                Number.isFinite(next) && next > 0 ? next : 0,
                            }));
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  className="h-11 w-full sm:w-auto"
                  onClick={() => createPurchase(group)}
                  disabled={!canCreate}
                >
                  {p.restockCreatePurchase}
                </Button>
                {hint ? (
                  <p className="text-sm text-muted-foreground">{hint}</p>
                ) : null}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
