/**
 * Developer session read helpers — server only, NOT server actions
 * (the credential hash must never be reachable from a browser).
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleKey } from "@/lib/supabase/env";
import {
  DEVELOPER_SESSION_COOKIE,
  verifyDeveloperSession,
  type DeveloperCredential,
} from "@/lib/admin/developer-login";

/**
 * cache(): per-request dedupe — the admin guard + every data helper
 * used to repeat this RPC once per helper on one page load.
 */
export const getDeveloperCredential = cache(
  async (): Promise<DeveloperCredential | null> => {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("get_developer_login");
    if (error || !data || typeof data !== "object") return null;
    const row = data as Record<string, unknown>;
    if (
      typeof row.username !== "string" ||
      typeof row.salt !== "string" ||
      typeof row.hash !== "string"
    ) {
      return null;
    }
    return { username: row.username, salt: row.salt, hash: row.hash };
  } catch {
    return null;
  }
  },
);

export const hasDeveloperSession = cache(async (): Promise<boolean> => {
  const store = await cookies();
  const token = store.get(DEVELOPER_SESSION_COOKIE)?.value;
  if (!token) return false;
  const credential = await getDeveloperCredential();
  return verifyDeveloperSession(
    token,
    getSupabaseServiceRoleKey(),
    credential,
  );
});

