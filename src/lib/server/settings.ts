import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, requireMembership } from "@/lib/server/membership";
import type {
  OrganizationRow,
  ProfileRow,
} from "@/lib/supabase/database.types";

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

/**
 * The signed-in user's own profile row (name, phone, date of birth,
 * gender, address, photo) — the source of truth for Settings → My
 * account. The row is created for every auth user by the
 * handle_new_user trigger (migration 0001), so it always exists; a
 * missing row is treated as "not loaded" rather than invented.
 */
export async function getMyProfile(): Promise<ProfileRow | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, phone, date_of_birth, gender, address, avatar_url, created_at, updated_at",
    )
    .eq("id", user.id)
    .single();
  if (error || !data) return null;
  return data as ProfileRow;
}
