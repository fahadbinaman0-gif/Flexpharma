import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BranchRow } from "@/lib/supabase/database.types";

/**
 * Date-range + branch filter for report pages (Phase 6).
 * A plain GET form — no client JavaScript. The page reads the query
 * string back through searchParams and validates it server-side.
 */
export function ReportFilterForm({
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
  return (
    <form method="get" action={action} className="mb-4 flex flex-wrap items-end gap-3">
      {extra?.map((field) => (
        <input key={field.name} type="hidden" name={field.name} value={field.value} />
      ))}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="from">From</Label>
        <Input id="from" type="date" name="from" defaultValue={from} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="to">To</Label>
        <Input id="to" type="date" name="to" defaultValue={to} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="branchId">Branch</Label>
        <select
          id="branchId"
          name="branchId"
          defaultValue={branchId ?? ""}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">All branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" variant="secondary">
        Show
      </Button>
    </form>
  );
}
