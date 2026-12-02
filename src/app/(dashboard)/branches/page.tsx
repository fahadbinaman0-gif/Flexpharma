import { redirect } from "next/navigation";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { listBranches } from "@/lib/server/inventory";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.branches.title}
        description={t.branches.description}
      />

      <Card>
        <CardContent className="pt-6">
          <p className="text-sm font-medium">
            {t.branches.usage
              .replace("{count}", String(branches.length))
              .replace(
                "{max}",
                limits.maxBranches === null
                  ? t.branches.unlimited
                  : String(limits.maxBranches),
              )
              .replace("{plan}", limits.name)}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {t.branches.defaultNote}
          </p>
          <div className="mt-4">
            <BranchForm />
          </div>
        </CardContent>
      </Card>

      <BranchTable branches={branches} />
    </div>
  );
}
