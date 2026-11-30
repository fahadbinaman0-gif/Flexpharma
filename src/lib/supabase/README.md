# `src/lib/supabase/` — Supabase clients (Phase 2)

- `env.ts` — env-var access + `isSupabaseConfigured()`. No real secrets here.
- `database.types.ts` — typed shape of the Phase 2 tables (organizations,
  branches, profiles, memberships) and the `create_pharmacy` RPC.
- `client.ts` — browser client. Public URL + anon key only; RLS applies.
- `server.ts` — server client (Server Components / Actions / Route
  Handlers). Reads the session from cookies; callers validate it with
  `getUser()`.
- `admin.ts` — service-role client. **SERVER ONLY, bypasses RLS.** Never
  import it from a client component or the proxy. Phase 2 onboarding does
  not need it (the `create_pharmacy` SECURITY DEFINER function creates the
  first Owner membership).

Migrations live in `supabase/migrations/` at the project root.
