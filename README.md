# PharmacyOS BD

**Manage Your Pharmacy. Simplify Your Business.**

Multi-tenant SaaS for independent retail pharmacies in Bangladesh — medicine
inventory, batch-wise stock, expiry control, purchases, POS sales, expenses
and reports. Built phase by phase; see the Phase 0 plan PDF in the goal
folder for the full roadmap.

## Current status: Phase 2 — Supabase Database, Authentication and Multi-Tenancy

What exists now (on top of Phase 1):

- Supabase Auth: registration, login, logout, password reset
  (forgot-password + reset via email), and pharmacy onboarding
  (account → organization + first branch → Owner → dashboard)
- Multi-tenancy: organizations, branches, profiles, memberships
  (`supabase/migrations/0001_phase2_tenancy.sql`), Owner / Manager /
  Staff roles, Row Level Security on all tenant tables, and server-side
  permission checks. The browser never decides the organization:
  server code resolves it from the user's membership.
- Route protection: `src/proxy.ts` refreshes the session and redirects
  unauthenticated users to `/login`; the dashboard layout re-checks
  membership, and Settings is Owner-only on the server.
- Duplicate-membership protection: `UNIQUE(organization_id, user_id)`
  in the database, plus a server check that sends an already-onboarded
  user to the dashboard instead of creating a second pharmacy.

What does **not** exist yet (and is not faked):

- No live Supabase project is connected in this workspace — see
  "Phase 2 setup" below. Until env vars are set, auth pages show a
  clear "not configured" notice and sign-in is refused with a friendly
  error. Live-database behaviour (RLS, onboarding RPC, email flows)
  could NOT be tested here and must be tested after setup.
- No business data — the dashboard still shows an empty state, not
  invented figures. Medicines, inventory, POS, purchases, suppliers
  and reports remain placeholders for Phases 3–6.

## Run it

Requires Node.js 20+ (built and tested with Node v24.22.1, npm 10.9.4).

```bash
cd pharmacyos-bd
npm install
npm run dev        # http://localhost:3000 — redirects to /dashboard
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests (money, dates, i18n, auth validation)
npm run build      # production build
npm start          # serve the production build
```

No environment variables are needed to build the app, but login /
registration / onboarding need a Supabase project (Phase 2 setup below).

## Phase 2 setup (manual — needs a Supabase project)

No live Supabase project exists yet, and no credentials are stored in
this repo. To connect one:

1. Create a project at https://supabase.com/dashboard (free tier is fine).
2. In the Supabase dashboard → SQL Editor, paste and run
   `supabase/migrations/0001_phase2_tenancy.sql` (once). This creates
   organizations, branches, profiles, memberships, RLS policies, the
   `handle_new_user` trigger and the `create_pharmacy` function.
   (Alternative: `supabase link --project-ref <ref>` then
   `supabase db push` from this folder.)
3. In Supabase → Authentication → URL Configuration, set the Site URL to
   your app URL (e.g. `http://localhost:3000`) and add it as a Redirect
   URL — otherwise email confirmation / password-reset links will not
   return to the app.
4. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` — Project Settings → API → Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Project Settings → API → anon key
   - `SUPABASE_SERVICE_ROLE_KEY` — Project Settings → API → service_role
     key (server only; never commit `.env.local`, never expose it in the
     browser — Phase 2 does not use it, it is reserved for future admin work)
   - `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` for local dev
5. Restart `npm run dev` and test: register → create pharmacy → log out
   → log in → open Settings (Owner only). Also test the negative cases:
   a second user must not see the first pharmacy, and a Staff member
   must be redirected away from Settings. (Staff creation UI arrives
   in a later phase; for now a second user can only be an Owner of
   their own pharmacy.)
6. Email confirmation: Supabase sends confirmation emails by default.
   If confirmation is ON, a new account must confirm by email before
   signing in; the register screen tells the user this. For local
   testing you can turn it off in Authentication → Providers → Email
   ("Confirm email" off) — the app handles both cases.

## Folder structure

```
src/
  app/
    (auth)/login, register/     # auth UI preview (Phase 2 = real auth)
    (dashboard)/                # dashboard, medicines, inventory, pos,
                                # purchases, suppliers, reports, settings
    layout.tsx  page.tsx  globals.css
  components/
    ui/        # shadcn/ui-style primitives: button, input, label, card,
               # badge, separator, skeleton
    layout/    # sidebar, topbar, app-shell, page-header, language-toggle
    states/    # loading, empty, error, placeholder-page
  lib/
    utils.ts            # cn() class merging
    money.ts            # BDT display formatting (display only; real money
                        # maths is server-side NUMERIC in later phases)
    dates.ts            # Asia/Dhaka date/time formatting
    i18n/               # en/bn dictionaries + language context
    validation/         # Zod schemas (re-checked server-side — see
                        # src/lib/server/auth-actions.ts)
    server/             # Server-only logic: permissions, membership
                        # (DAL), auth Server Actions
    supabase/           # Browser + server + admin (server-only) clients,
                        # env config, typed database shape
tests/
  unit/                 # Vitest: money, dates, i18n, auth validation,
                        # permissions, onboarding, migration static checks
supabase/
  migrations/          # Numbered SQL: 0001_phase2_tenancy.sql
```

## Notes

- Vitest 3 is used deliberately: the latest Vitest 5 requires
  `@types/node >= 22`, which conflicts with the scaffold's `@types/node@20`.
  It was installed with `--legacy-peer-deps`; revisit when the scaffold's
  Node types are upgraded.
- Light theme only, as specified in Phase 0. No dark-mode toggle in Phase 1.
