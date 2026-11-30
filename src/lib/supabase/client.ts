"use client";

import { createBrowserClient } from "@supabase/ssr";
import {
  SUPABASE_PLACEHOLDER_ANON_KEY,
  SUPABASE_PLACEHOLDER_URL,
  getSupabaseAnonKey,
  getSupabaseUrl,
} from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Browser Supabase client. Uses ONLY the public URL + anon key, so it is
 * safe to use in client components. Row Level Security applies to every
 * query made with this client — it can never read another pharmacy's data.
 *
 * When env vars are absent the client is built with placeholder values so
 * importing it never throws; server actions refuse to run and auth pages
 * show a "not configured" notice instead (see isSupabaseConfigured()).
 */
export function createClient() {
  return createBrowserClient<Database>(
    getSupabaseUrl() || SUPABASE_PLACEHOLDER_URL,
    getSupabaseAnonKey() || SUPABASE_PLACEHOLDER_ANON_KEY,
  );
}
