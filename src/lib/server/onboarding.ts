import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { getWelcomeDismissedAt } from "@/lib/server/shelf-setup";

/**
 * The two checklist inputs the dashboard page does not already load:
 * whether the pharmacy profile is complete, and how many medicines
 * the pharmacy has. Everything else (sellable batches from the stock
 * summary, sale count from the sales list) is already on the page,
 * so it is passed in by the caller instead of re-queried here.
 *
 * Tenant isolation: the organization comes from the authenticated
 * membership (never a browser-sent id) and the medicine count is
 * filtered to that organization — RLS restricts it to members too.
 */
export async function getOnboardingSetupState(): Promise<{
  profileComplete: boolean;
  medicineCount: number;
  welcomeDismissedAt: string | null;
}> {
  const ctx = await requireMembership();
  const supabase = await createClient();
  const [{ count, error }, welcomeDismissedAt] = await Promise.all([
    supabase
      .from("medicines")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.organization.id),
    // Null before migration 0047 is applied — the welcome banner
    // shows and dismissal simply does not persist yet.
    getWelcomeDismissedAt(ctx.organization.id),
  ]);
  return {
    welcomeDismissedAt,
    // Name, phone and address are mandatory at signup, so the drug
    // licence number is the profile field that is still open — and
    // it is the one that prints on invoices.
    profileComplete: (ctx.organization.drug_license_no ?? "").trim()
      .length > 0,
    // A failed count never marks the step done: the checklist stays
    // visible rather than claiming medicines exist.
    medicineCount: error ? 0 : (count ?? 0),
  };
}
