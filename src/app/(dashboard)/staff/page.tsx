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
import { LayoutGrid, UserPlus, Users } from "lucide-react";
import { SettingsSectionCard } from "@/components/settings/settings-section";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { ModuleAccessForm } from "@/components/staff/module-access-form";
import { StaffCreateForm } from "@/components/staff/staff-create-form";
import { StaffTable } from "@/components/staff/staff-table";
import { StaffInviteCard } from "@/components/staff/staff-invite-card";
import { listStaffInvites } from "@/lib/server/staff-invites";
import { Mail } from "lucide-react";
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
  const invites = await listStaffInvites(ctx.organization.id);
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  const counted =
    members.filter((m) => m.status === "active" || m.status === "invited")
      .length +
    (invites?.filter((i) => i.status === "pending").length ?? 0);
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

  const usageText = t.staff.usage
    .replace("{count}", String(counted))
    .replace(
      "{max}",
      limits.maxUsers === null ? t.staff.unlimited : String(limits.maxUsers),
    )
    .replace("{plan}", limits.name);
  const usagePct =
    limits.maxUsers === null
      ? null
      : Math.min(100, Math.round((counted / limits.maxUsers) * 100));

  return (
    <div className="flex flex-col gap-4">
      <BackLink
        href="/settings/manage"
        label={t.pages.settings.backToManage}
        className="mb-0 self-start"
      />
      <PageHeader title={t.staff.title} />

      <SettingsSectionCard icon={Users} title={usageText} className="overflow-hidden rounded-[1.5rem] border-transparent bg-gradient-to-br from-[#171233] via-[#3b2d8f] to-[#0b5578] text-white shadow-[0_20px_44px_-18px_rgb(59_45_143/0.65)]">
        <p className="mb-2 text-2xl font-bold leading-none">
          {counted}
          <span className="text-sm font-medium text-white/70">
            {" / "}
            {limits.maxUsers === null ? t.staff.unlimited : limits.maxUsers}
            {" · "}
            {limits.name}
          </span>
        </p>
        {usagePct !== null ? (
          <div
            className="h-2.5 overflow-hidden rounded-full bg-white/20"
            role="progressbar"
            aria-valuenow={counted}
            aria-valuemax={limits.maxUsers ?? undefined}
            aria-label={usageText}
          >
            <div
              className={
                usagePct >= 100
                  ? "h-full rounded-full bg-red-500"
                  : usagePct >= 80
                    ? "h-full rounded-full bg-amber-500"
                    : "h-full rounded-full bg-gradient-to-r from-violet-300 to-teal-300"
              }
              style={{ width: `${usagePct}%` }}
            />
          </div>
        ) : null}
      </SettingsSectionCard>

      {invites !== null ? (
        <SettingsSectionCard icon={Mail} title={t.staff.inviteTitle} className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
          <StaffInviteCard invites={invites} />
        </SettingsSectionCard>
      ) : null}

      <SettingsSectionCard icon={UserPlus} title={t.staff.addTitle} className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
        <StaffCreateForm />
      </SettingsSectionCard>

      <StaffTable members={members} currentUserId={ctx.user.id} />

      <SettingsSectionCard icon={LayoutGrid} title={t.moduleAccess.title} className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
        <ModuleAccessForm
          initial={{ manager: accessFor("manager"), staff: accessFor("staff") }}
        />
      </SettingsSectionCard>
    </div>
  );
}
