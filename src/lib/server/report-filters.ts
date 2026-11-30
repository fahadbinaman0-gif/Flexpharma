import { monthStart } from "@/lib/validation/reports";
import { todayDhakaISO } from "@/lib/dates";

/**
 * Parse a report page's query string into a validated range.
 * Missing or invalid values fall back to the current month up to
 * today (Dhaka). An unknown branch id falls back to all branches.
 * The page, not the browser, decides what is valid.
 */
export function parseReportParams(
  params: { from?: string; to?: string; branchId?: string },
  branchIds: string[],
): { from: string; to: string; branchId: string | null } {
  const today = todayDhakaISO();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.from ?? "")
    ? (params.from as string)
    : monthStart(today);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(params.to ?? "")
    ? (params.to as string)
    : today;
  const branchId =
    params.branchId && branchIds.includes(params.branchId)
      ? params.branchId
      : null;
  return from <= to ? { from, to, branchId } : { from, to: from, branchId };
}
