import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { listBranches } from "@/lib/server/inventory";
import { requirePermission } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";

/**
 * New expense (Phase 6). Owner / Manager only — enforced by the
 * server action as well as by this page's permission check.
 */
export default async function NewExpensePage() {
  await requirePermission("expenses.manage");
  const branches = await listBranches();
  return (
    <div>
      <PageHeader
        title="New expense"
        description="Record a business expense. It becomes a permanent record — expenses are never edited or deleted."
      />
      <Card>
        <CardContent className="pt-6">
          <ExpenseForm branches={branches} defaultDate={todayDhakaISO()} />
        </CardContent>
      </Card>
    </div>
  );
}
