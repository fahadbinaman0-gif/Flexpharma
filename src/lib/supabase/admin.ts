import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleKey, getSupabaseUrl } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Service-role (admin) Supabase client — SERVER ONLY.
 *
 * It bypasses Row Level Security, so it must NEVER be imported by a
 * client component, a proxy, or any code that runs in the browser.
 * It is used only for trusted server-side admin work (e.g. future staff
 * invites). Phase 2 onboarding does NOT need it: the create_pharmacy
 * SECURITY DEFINER function handles the first Owner membership.
 *
 * Throws when the key is missing instead of silently falling back —
 * a missing admin key must be a loud configuration error, never a
 * half-working admin path.
 */
export function createAdminClient() {
  const url = getSupabaseUrl();
  const serviceRoleKey = getSupabaseServiceRoleKey();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase service-role key is not configured. " +
        "Set SUPABASE_SERVICE_ROLE_KEY on the server only — never in browser code.",
    );
  }
  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
