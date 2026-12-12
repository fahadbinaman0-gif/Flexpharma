import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  isToggleableModule,
  TOGGLEABLE_MODULES,
} from "@/lib/modules";
import { resolveModuleAccess } from "@/lib/server/module-access";

/**
 * Guard for owner-controlled module access (migration 0027): the
 * effective access rules must be right, and the wiring — migration,
 * requirePermission consult, sidebar filter, layout gate, staff page
 * form — must be present. This does NOT prove anything against a live
 * database — that needs the migration run and a live click-through.
 */
const migration = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0027_module_access.sql",
  ),
  "utf8",
);
const membership = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/membership.ts"),
  "utf8",
);
const navigation = readFileSync(
  path.resolve(__dirname, "../../src/lib/navigation.ts"),
  "utf8",
);
const sidebar = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/sidebar.tsx"),
  "utf8",
);
const layout = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/layout.tsx"),
  "utf8",
);
const staffPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/staff/page.tsx"),
  "utf8",
);
const actions = readFileSync(
  path.resolve(
    __dirname,
    "../../src/lib/server/module-access-actions.ts",
  ),
  "utf8",
);

describe("Module access — effective rules", () => {
  it("covers exactly the ten toggleable modules", () => {
    expect(TOGGLEABLE_MODULES).toHaveLength(10);
    expect(TOGGLEABLE_MODULES).toContain("pos.sell");
    expect(TOGGLEABLE_MODULES).toContain("reports.view");
    expect(TOGGLEABLE_MODULES).toContain("prescriptions.manage");
    expect(TOGGLEABLE_MODULES).toContain("appointments.manage");
    expect(isToggleableModule("staff.manage")).toBe(false);
    expect(isToggleableModule("settings.manage")).toBe(false);
    expect(isToggleableModule("reports.viewAll")).toBe(false);
  });

  it("owners always have everything, toggles or not", () => {
    expect(
      resolveModuleAccess("owner", "medicines.manage", {
        "medicines.manage": false,
      }),
    ).toBe(true);
    expect(
      resolveModuleAccess("owner", "reports.viewAll", {}),
    ).toBe(true);
  });

  it("without a stored toggle the built-in default applies", () => {
    expect(resolveModuleAccess("staff", "pos.sell", {})).toBe(true);
    expect(resolveModuleAccess("staff", "medicines.manage", {})).toBe(false);
    expect(resolveModuleAccess("manager", "medicines.manage", {})).toBe(true);
    expect(resolveModuleAccess("manager", "reports.view", {})).toBe(true);
    expect(resolveModuleAccess("manager", "staff.manage", {})).toBe(false);
    // Prescriptions (migration 0045): Manager ON, Staff OFF by
    // default — patient privacy; the Owner's switch can change either.
    expect(resolveModuleAccess("manager", "prescriptions.manage", {})).toBe(true);
    expect(resolveModuleAccess("staff", "prescriptions.manage", {})).toBe(false);
    expect(
      resolveModuleAccess("staff", "prescriptions.manage", {
        "prescriptions.manage": true,
      }),
    ).toBe(true);
    expect(
      resolveModuleAccess("manager", "prescriptions.manage", {
        "prescriptions.manage": false,
      }),
    ).toBe(false);
    expect(
      resolveModuleAccess("owner", "prescriptions.manage", {
        "prescriptions.manage": false,
      }),
    ).toBe(true);
  });

  it("a stored toggle is the authority, on or off", () => {
    expect(
      resolveModuleAccess("staff", "medicines.manage", {
        "medicines.manage": true,
      }),
    ).toBe(true);
    expect(
      resolveModuleAccess("manager", "reports.view", {
        "reports.view": false,
      }),
    ).toBe(false);
    expect(
      resolveModuleAccess("staff", "pos.sell", { "pos.sell": false }),
    ).toBe(false);
  });
});

describe("Module access — wiring", () => {
  it("migration 0027 creates the table with owner-only writes", () => {
    expect(migration).toContain(
      "create table if not exists public.organization_module_access",
    );
    expect(migration).toContain("unique (organization_id, role, module)");
    expect(migration).toContain('"module_access_insert_owner"');
    expect(migration).toContain('"module_access_update_owner"');
    expect(migration).toContain('"module_access_select_members"');
    expect(migration).not.toMatch(/for delete/i);
  });

  it("requirePermission consults the Owner's switch", () => {
    expect(membership).toContain("canPerformForOrg");
    expect(membership).toContain(
      "The pharmacy owner switched off this module for your role.",
    );
  });

  it("a switch ON grants a module the role lacks by default", () => {
    // The static role check used to run first and throw before the
    // switch was ever consulted, so Staff whose Owner had switched
    // Medicines ON could open the module but every action refused.
    // requirePermission must reach canPerformForOrg without that gate.
    expect(membership).not.toContain(
      "if (!canPerform(ctx.membership.role, permission))",
    );
    for (const file of [
      "../../src/app/(dashboard)/medicines/page.tsx",
      "../../src/app/(dashboard)/medicines/[id]/page.tsx",
      "../../src/app/(dashboard)/medicines/catalog/page.tsx",
      "../../src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
    ]) {
      const src = readFileSync(path.resolve(__dirname, file), "utf8");
      expect(src).toContain("canPerformForOrg");
      expect(src).not.toContain('canPerform(role, "medicines.manage")');
    }
  });

  it("every nav item carries its permission and the sidebar filters on it", () => {
    expect(navigation).toContain('permission: "pos.sell"');
    expect(navigation).toContain('permission: "medicines.manage"');
    expect(navigation).toContain('permission: "staff.manage"');
    expect(sidebar).toContain("allowedPermissions");
    expect(sidebar).toContain("allowedPermissions.includes(item.permission)");
  });

  it("the dashboard layout gates direct visits and feeds the sidebar", () => {
    expect(layout).toContain('get("x-pathname")');
    expect(layout).toContain("resolveModuleAccess(membership.role");
    expect(layout).toContain("allowedPermissions={allowedPermissions}");
  });

  it("the staff page renders the module access form", () => {
    expect(staffPage).toContain("ModuleAccessForm");
    expect(staffPage).toContain("t.moduleAccess.title");
    expect(actions).toContain('requirePermission("staff.manage")');
    expect(actions).toContain(
      'upsert(rows, { onConflict: "organization_id,role,module" })',
    );
  });
});
