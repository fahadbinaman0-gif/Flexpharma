import { redirect } from "next/navigation";
import { AuthError, requirePermission } from "@/lib/server/membership";
import {
  getModuleAccess,
  resolveModuleAccess,
} from "@/lib/server/module-access";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import { listStaff } from "@/lib/server/staff";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ModuleAccessForm } from "@/components/staff/module-access-form";
import { StaffCreateForm } from "@/components/staff/staff-create-form";
import { StaffTable } from "@/components/staff/staff-table";
import { getServerDictionary } from "@/lib/i18n/server";
import type { Permission } from "@/lib/server/permissions";

/**
 * Staff — Owner only (Phase 0 permission matrix, "staff.manage").
 * The role is checked on the SERVER from the user's membership before
 * anything renders. Staff and Managers are sent back to the dashboard;
 * hiding the sidebar link alone would never be enough.
 *
 * Phase 11 (redesigned 2026-12-01): the Owner creates staff accounts
 * directly and sets their password — no invite email. The membership
 * is 'active' at once (see add_staff_member). The plan's user limit is
 * enforced atomically by the add_staff_member RPC.
 */
export default async function StaffPage() {
  let ctx;
  try {
    ctx = await requirePermission("staff.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      if (error.code === "no-membership") redirect("/create-pharmacy");
      redirect("/dashboard"); // forbidden
    }
    throw error;
  }

  const members = await listStaff();
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  const counted = members.filter(
    (m) => m.status === "active" || m.status === "invited",
  ).length;
  const t = await getServerDictionary();

  // Owner-controlled module access (migration 0027): the effective
  // on/off state per role — stored toggle when present, otherwise
  // the built-in role default.
  const [managerOverrides, staffOverrides] = await Promise.all([
    getModuleAccess(ctx.organization.id, "manager"),
    getModuleAccess(ctx.organization.id, "staff"),
  ]);
  const accessFor = (role: "manager" | "staff") => {
    const overrides = role === "manager" ? managerOverrides : staffOverrides;
    return Object.fromEntries(
      TOGGLEABLE_MODULES.map((module) => [
        module,
        resolveModuleAccess(role, module, overrides),
      ]),
    ) as Record<Permission, boolean>;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.staff.title}
        description={t.staff.description}
      />

      <Card>
        <CardContent className="pt-6">
          <p className="text-sm font-medium">
            {t.staff.usage
              .replace("{count}", String(counted))
              .replace(
                "{max}",
                limits.maxUsers === null
                  ? t.staff.unlimited
                  : String(limits.maxUsers),
              )
              .replace("{plan}", limits.name)}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t.staff.addDescription}
          </p>
          <div className="mt-4">
            <StaffCreateForm />
          </div>
        </CardContent>
      </Card>

      <StaffTable members={members} currentUserId={ctx.user.id} />

      <div>
        <h2 className="mb-3 text-base font-semibold">
          {t.moduleAccess.title}
        </h2>
        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
          {t.moduleAccess.description}
        </p>
        <ModuleAccessForm
          initial={{ manager: accessFor("manager"), staff: accessFor("staff") }}
        />
      </div>
    </div>
  );
}
