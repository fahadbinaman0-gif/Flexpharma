/**
 * Supabase environment configuration.
 *
 * Only three variables exist, and only the two NEXT_PUBLIC_* ones may ever
 * reach the browser. The service-role key is server-only and is never
 * imported by client code (see src/lib/supabase/admin.ts).
 *
 * No live Supabase project exists yet. Until the variables are set, the
 * app runs in "not configured" mode: auth pages show a clear notice
 * instead of crashing, and server code refuses auth operations with a
 * friendly error. Nothing here contains a real secret.
 */

export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
}

export function getSupabaseAnonKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
}

export function getSupabaseServiceRoleKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

/** True only when the public URL + anon key are both set. */
export function isSupabaseConfigured(): boolean {
  return getSupabaseUrl().length > 0 && getSupabaseAnonKey().length > 0;
}

/**
 * Placeholder values used ONLY so that importing a Supabase client never
 * throws at build time when env vars are absent. They point nowhere real,
 * and every server action checks isSupabaseConfigured() before use.
 */
export const SUPABASE_PLACEHOLDER_URL = "https://placeholder.supabase.co";
export const SUPABASE_PLACEHOLDER_ANON_KEY = "placeholder-anon-key";
