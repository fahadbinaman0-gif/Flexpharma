import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import type { OrganizationRow } from "@/lib/supabase/database.types";

/**
 * Settings reads — server only. The pharmacy profile comes from the
 * organizations row of the caller's own membership; the name shown
 * for the account comes from the profiles row. Both tables already
 * carry RLS for exactly these reads (organizations_select_members,
 * profiles_select_own, migration 0001).
 */
export async function getPharmacyProfile(): Promise<OrganizationRow | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", organization.id)
    .single();
  if (error || !data) return null;
  return data as OrganizationRow;
}
