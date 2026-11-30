import { createServerClient } from "@supabase/ssr";
import { connection } from "next/server";
import { cookies } from "next/headers";
import {
  SUPABASE_PLACEHOLDER_ANON_KEY,
  SUPABASE_PLACEHOLDER_URL,
  getSupabaseAnonKey,
  getSupabaseUrl,
} from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Server Supabase client (Server Components, Server Actions, Route
 * Handlers). Reads the user's session from cookies and validates it with
 * getUser() — never trust a session id or an organization_id from the
 * browser. RLS applies to every query made with this client.
 *
 * NOTE (Next 16): cookies() is async, so this factory is async too.
 *
 * `await connection()` MUST stay the first line: the Supabase client
 * constructor reads the session clock (Date.now()) the moment it is
 * built, and Next 16 treats that as an unstable value during
 * prerendering — the page then fails with a 500 (seen live on
 * /medicines, digest 1929004280). connection() stops the prerender
 * attempt here, before any client is built, so every page that reads
 * Supabase renders at request time only. The dashboard layout's own
 * connection() does not shield the page segments.
 */
export async function createClient() {
  await connection();
  const cookieStore = await cookies();
  return createServerClient<Database>(
    getSupabaseUrl() || SUPABASE_PLACEHOLDER_URL,
    getSupabaseAnonKey() || SUPABASE_PLACEHOLDER_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component where cookies are read-only;
            // the proxy (src/proxy.ts) refreshes the session instead.
          }
        },
      },
    },
  );
}
