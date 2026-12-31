import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BranchRow } from "@/lib/supabase/database.types";
import { getServerDictionary } from "@/lib/i18n/server";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Date-range + branch filter for report pages (Phase 6).
 * A plain GET form — no client JavaScript. The page reads the query
 * string back through searchParams and validates it server-side.
 */
export async function ReportFilterForm({
  action,
  from,
  to,
  branchId,
  branches,
  extra,
}: {
  action: string;
  from: string;
  to: string;
  branchId: string | null;
  branches: BranchRow[];
  /** Extra hidden fields (e.g. the expiry bucket) preserved across submits. */
  extra?: { name: string; value: string }[];
}) {
  const t = await getServerDictionary();
  return (
    <form method="get" action={action} className="mb-4 grid grid-cols-2 items-end gap-3 rounded-2xl border border-brand-100 bg-card p-3 shadow-sm sm:flex sm:flex-wrap">
      {extra?.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="from">{t.reports.from}</Label>
        <Input id="from" type="date" name="from" defaultValue={from} className="min-w-0" />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="to">{t.reports.to}</Label>
        <Input id="to" type="date" name="to" defaultValue={to} className="min-w-0" />
      </div>
      <div className="col-span-2 flex min-w-0 flex-col gap-1.5 sm:col-span-1 sm:flex-1">
        <Label htmlFor="branchId">{t.reports.branch}</Label>
        <PremiumSelect
          id="branchId"
          name="branchId"
          defaultValue={branchId ?? ""}
          className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">{t.reports.allBranches}</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </PremiumSelect>
      </div>
      <Button type="submit" variant="secondary" className="col-span-2 h-10 sm:col-span-1">
        {t.reports.show}
      </Button>
    </form>
  );
}
