import type { Dictionary } from "@/lib/i18n/dictionary";
import type { Permission } from "@/lib/server/permissions";

/**
 * The eight toggleable modules (migration 0027) — client-safe.
 * This file must NEVER import anything server-only (no Supabase
 * client, no next/headers): the Owner's module form is a client
 * component and imports these constants directly.
 */
export const TOGGLEABLE_MODULES = [
  "pos.sell",
  "medicines.manage",
  "inventory.manage",
  "purchases.manage",
  "suppliers.manage",
  "customers.manage",
  "expenses.manage",
  "reports.view",
] as const;

export type ToggleableModule = (typeof TOGGLEABLE_MODULES)[number];

export function isToggleableModule(
  permission: Permission,
): permission is ToggleableModule {
  return (TOGGLEABLE_MODULES as readonly Permission[]).includes(permission);
}

/** Dictionary key for each module's label + description. */
export const MODULE_LABEL_KEYS: Record<
  ToggleableModule,
  keyof Dictionary["moduleAccess"]["modules"]
> = {
  "pos.sell": "posSell",
  "medicines.manage": "medicinesManage",
  "inventory.manage": "inventoryManage",
  "purchases.manage": "purchasesManage",
  "suppliers.manage": "suppliersManage",
  "customers.manage": "customersManage",
  "expenses.manage": "expensesManage",
  "reports.view": "reportsView",
};
