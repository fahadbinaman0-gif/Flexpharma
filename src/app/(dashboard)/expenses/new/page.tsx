import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { listBranches } from "@/lib/server/inventory";
import { requirePermission } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * New expense (Phase 6). Owner / Manager only — enforced by the
 * server action as well as by this page's permission check.
 */
export default async function NewExpensePage() {
  await requirePermission("expenses.manage");
  const branches = await listBranches();
  const t = await getServerDictionary();
  return (
    <div>
      <BackLink href="/expenses" label={t.expenses.backToExpenses} />
      <PageHeader
        title={t.expenses.addExpense}
        description={t.expenses.newDesc}
      />
      <Card>
        <CardContent className="pt-6">
          <ExpenseForm branches={branches} defaultDate={todayDhakaISO()} />
        </CardContent>
      </Card>
    </div>
  );
}
