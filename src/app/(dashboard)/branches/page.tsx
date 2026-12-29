import { redirect } from "next/navigation";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { listBranches } from "@/lib/server/inventory";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";
import { GitBranch, Plus } from "lucide-react";
import { SettingsSectionCard } from "@/components/settings/settings-section";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { BranchForm } from "@/components/branches/branch-form";
import { BranchTable } from "@/components/branches/branch-table";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Branches — Owner + Manager (Phase 0 permission matrix,
 * "inventory.manage").
 * The role is checked on the SERVER from the user's membership before
 * anything renders. Staff are sent back to the dashboard; hiding the
 * sidebar link alone would never be enough.
 *
 * Phase 12: a pharmacy has one default branch (the one created at
 * onboarding). More branches can be added up to the plan's limit
 * (Starter 1, Standard 1, Professional 3, Business unlimited), and
 * the default can be switched — the switch runs inside one database
 * transaction so the pharmacy is never left without a default.
 * Every sale, purchase and expense already picks its branch when it
 * is recorded, so this page is where branches are created and the
 * default is chosen.
 */
export default async function BranchesPage() {
  try {
    await requirePermission("inventory.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      if (error.code === "no-membership") redirect("/create-pharmacy");
      redirect("/dashboard"); // forbidden
    }
    throw error;
  }

  const branches = await listBranches();
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  const t = await getServerDictionary();

  const usageText = t.branches.usage
    .replace("{count}", String(branches.length))
    .replace(
      "{max}",
      limits.maxBranches === null
        ? t.branches.unlimited
        : String(limits.maxBranches),
    )
    .replace("{plan}", limits.name);
  const usagePct =
    limits.maxBranches === null
      ? null
      : Math.min(100, Math.round((branches.length / limits.maxBranches) * 100));

  return (
    <div className="flex flex-col gap-4">
      <BackLink
        href="/settings/manage"
        label={t.pages.settings.backToManage}
        className="mb-0 self-start"
      />
      <PageHeader title={t.branches.title} />

      <SettingsSectionCard icon={GitBranch} title={usageText} className="overflow-hidden rounded-[1.5rem] border-transparent bg-gradient-to-br from-[#06283d] via-[#0b5578] to-teal-600 text-white shadow-[0_20px_44px_-18px_rgb(6_40_61/0.65)]">
        <p className="mb-2 text-2xl font-bold leading-none tabular-nums">
          {branches.length}
          <span className="text-sm font-medium text-white/70">
            {" / "}
            {limits.maxBranches === null
              ? t.branches.unlimited
              : limits.maxBranches}
            {" · "}
            {limits.name}
          </span>
        </p>
        {usagePct !== null ? (
          <div
            className="h-2.5 overflow-hidden rounded-full bg-white/20"
            role="progressbar"
            aria-valuenow={branches.length}
            aria-valuemax={limits.maxBranches ?? undefined}
            aria-label={usageText}
          >
            <div
              className={
                usagePct >= 100
                  ? "h-full rounded-full bg-red-500"
                  : usagePct >= 80
                    ? "h-full rounded-full bg-amber-500"
                    : "h-full rounded-full bg-gradient-to-r from-teal-300 to-emerald-300"
              }
              style={{ width: `${usagePct}%` }}
            />
          </div>
        ) : null}
        <p className="mt-2.5 text-[13px] leading-relaxed text-white/75">
          {t.branches.defaultNote}
        </p>
      </SettingsSectionCard>

      <SettingsSectionCard icon={Plus} title={t.branches.createBranch} className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
        <BranchForm />
      </SettingsSectionCard>

      <BranchTable branches={branches} />
    </div>
  );
}
