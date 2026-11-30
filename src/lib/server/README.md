# `src/lib/server/` — server-only logic (Phase 2)

- `permissions.ts` — pure role/permission helpers (Phase 0 matrix).
  No database, no session: unit-testable. A role from the browser is
  never trusted; server code passes the role resolved from membership.
- `membership.ts` — the data-access layer for auth: `getCurrentUser()`
  (via `getUser()`), `getMemberships()`, `requireMembership()`,
  `requirePermission()`, `verifyBranchOwnership()`,
  `resolveOrganization()`. An organization_id from the browser is only
  ever validated against the membership list.
- `auth-actions.ts` — Server Actions: sign in, sign up, sign out,
  password reset, and pharmacy onboarding (`create_pharmacy` RPC).
  Every action re-validates input with Zod and returns safe errors.
- `platform-admin.ts` — Developer Panel guard: `isPlatformAdmin()`
  (row in `platform_admins`, migration 0002) and
  `requirePlatformAdmin()`. A pharmacy Owner is NOT a platform admin;
  the first admin row is created once by the project owner in the
  Supabase SQL Editor — there is no public claim endpoint.
- `inventory.ts` — Phase 3 read helpers: medicines, branches, batches
  (with medicine), batch movements — all scoped to the user's own
  organization from their membership.
- `inventory-actions.ts` — Phase 3 Server Actions: create/update/
  deactivate medicine, add batch (via `add_batch` RPC), adjust stock
  (via `adjust_stock` RPC), and the clearly-marked DEMO seed +
  removal (via `remove_demo_data` RPC). Owner/Manager only; money is
  NUMERIC, never floating-point.

Pages never call the database directly; they call this layer.
