import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/supabase/database.types";
import {
  canPerform,
  type Permission,
} from "@/lib/server/permissions";
import { isToggleableModule } from "@/lib/modules";

/**
 * Owner-controlled module access (migration 0027).
 *
 * The Owner turns whole modules on or off for the Manager and Staff
 * roles of their own pharmacy. A module is one of the ten
 * toggleable permissions below; the Owner-only permissions
 * (staff.manage, settings.manage, subscription.manage, reports.viewAll)
 * are never toggleable, and the Owner always has everything.
 *
 * A missing row means "use the built-in default" — staff: POS only;
 * manager: every toggleable module. Once the Owner saves a toggle
 * for a role+module, that toggle is the authority: it can switch a
 * module OFF that the role has by default, or switch ON one the role
 * does not have (e.g. give Staff the Medicines module).
 */

export type ModuleAccessMap = Partial<Record<Permission, boolean>>;

/**
 * Read the stored overrides for one role (empty when never touched).
 * Cached per request: layout, sidebar and the action guard all ask
 * in the same request, and each ask was a database round trip.
 */
export const getModuleAccess = cache(
  async (
    organizationId: string,
    role: AppRole,
  ): Promise<ModuleAccessMap> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_module_access")
    .select("module, enabled")
    .eq("organization_id", organizationId)
    .eq("role", role);
  if (error || !data) return {};
    const map: ModuleAccessMap = {};
    for (const row of data) {
      map[row.module as Permission] = row.enabled;
    }
    return map;
  },
);

/**
 * The effective check: Owner always allowed; Manager / Staff follow
 * the stored toggle when a row exists, otherwise the built-in role
 * default. Pure-default helper for unit tests lives below.
 */
export function resolveModuleAccess(
  role: AppRole,
  permission: Permission,
  overrides: ModuleAccessMap,
): boolean {
  if (role === "owner") return canPerform(role, permission);
  if (!isToggleableModule(permission)) return canPerform(role, permission);
  const override = overrides[permission];
  if (override !== undefined) return override;
  return canPerform(role, permission);
}

export async function canPerformForOrg(
  organizationId: string,
  role: AppRole | null | undefined,
  permission: Permission,
): Promise<boolean> {
  if (!role) return false;
  if (role === "owner") return canPerform(role, permission);
  if (!isToggleableModule(permission)) return canPerform(role, permission);
  const overrides = await getModuleAccess(organizationId, role);
  return resolveModuleAccess(role, permission, overrides);
}

/** Every permission the role may currently use (for the sidebar). */
export async function listAllowedPermissions(
  organizationId: string,
  role: AppRole | null | undefined,
): Promise<Permission[]> {
  if (!role) return [];
  if (role === "owner") {
    return [
      "pos.sell",
      "medicines.manage",
      "inventory.manage",
      "purchases.manage",
      "suppliers.manage",
      "customers.manage",
      "prescriptions.manage",
      "appointments.manage",
      "expenses.manage",
      "reports.view",
      "reports.viewAll",
      "staff.manage",
      "settings.manage",
      "subscription.manage",
      "cost.view",
    ];
  }
  const overrides = await getModuleAccess(organizationId, role);
  const all: Permission[] = [
    "pos.sell",
    "medicines.manage",
    "inventory.manage",
    "purchases.manage",
    "suppliers.manage",
    "customers.manage",
    "prescriptions.manage",
    "appointments.manage",
    "expenses.manage",
    "reports.view",
  ];
  return all.filter((p) => resolveModuleAccess(role, p, overrides));
}
