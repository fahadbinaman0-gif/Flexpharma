-- 0054 — Staff invite system (owner 2026-12-20)
-- Owner invites staff by email; invitee opens /join/[token], sets own
-- name+password (or Google), membership created. Token stored HASHED
-- (sha256), single use, 7-day expiry. Service-role only: RLS on with
-- no policies, anon/authenticated revoked — app server checks
-- staff.manage before every read/write through the admin client.

create table if not exists public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'staff')),
  token_hash text not null unique,
  invited_by uuid,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists staff_invites_org_idx
  on public.staff_invites (organization_id, created_at desc);

alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from public;
revoke all on public.staff_invites from anon;
revoke all on public.staff_invites from authenticated;
grant all on public.staff_invites to service_role;
