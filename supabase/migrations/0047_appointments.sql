-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0047: appointments
-- ---------------------------------------------------------------------------
-- This file is shared by two features built one after the other:
-- the welcome setup flow (this section, added first) and the
-- appointments feature (added below it later). Each section is
-- purely additive; applying the file before either feature's code
-- ships does not change live production behaviour.
--
-- SECTION A — Welcome setup dismissal (owner request 2026-12-11,
-- from PharmaTrack screenshots: "Welcome — let's get your pharmacy
-- selling … I'll look around first").
--
-- One nullable timestamp on organizations: when the Owner or a
-- Manager chose "I'll look around first", the welcome banner stops
-- showing for that pharmacy (the /setup page itself stays
-- reachable from the Medicines page). NULL = never dismissed.
--
-- organizations UPDATE is Owner-only in RLS (migration 0001), but a
-- Manager must be able to dismiss too, so the write goes through
-- dismiss_welcome_setup(): SECURITY DEFINER, it checks the caller
-- is the pharmacy's Owner or Manager and touches only this one
-- column. The app reads the column with a separate query and
-- degrades gracefully (banner shown, dismissal not persisted)
-- until this migration is applied.
-- ---------------------------------------------------------------------------

alter table public.organizations
  add column if not exists welcome_setup_dismissed_at timestamptz;

create or replace function public.dismiss_welcome_setup(
  p_organization_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.organization_role(p_organization_id) not in ('owner', 'manager') then
    raise exception 'Only the Owner or a Manager can dismiss setup.';
  end if;
  update public.organizations
  set welcome_setup_dismissed_at = now()
  where id = p_organization_id
    and welcome_setup_dismissed_at is null;
end;
$$;

revoke all on function public.dismiss_welcome_setup(uuid) from public;
revoke all on function public.dismiss_welcome_setup(uuid) from anon;
grant execute on function public.dismiss_welcome_setup(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- SECTION B — Appointments module (owner request 2026-12-11, from
-- PharmaTrack screenshots: PATIENTS → Appointments; simple v1 in
-- Flexpharma's own design, following the prescriptions pattern of
-- migration 0045).
--
-- An appointment is a patient name, an optional phone (needed only
-- for the one-tap WhatsApp reminder — the app hides that button
-- without a valid Bangladeshi mobile), an optional doctor/service
-- note, the date/time (timestamptz; the app enters and displays it
-- in Asia/Dhaka), and a status: scheduled / done / cancelled /
-- no_show. Cancelling is a status, never a delete — the app offers
-- no hard delete; the delete policy below exists only so an
-- Owner/Manager can remove a row through the API if ever needed.
--
-- Privacy: appointment rows are patient data, so access follows the
-- Owner's module switch (migration 0027): "appointments" is the
-- 10th toggleable module. Defaults: Owner always, Manager ON,
-- Staff OFF. can_access_appointments() enforces the same rule in
-- RLS, so a switched-off role cannot read patient data even by
-- calling the API directly.
--
-- Purely additive: a new table, a new helper function, and a WIDER
-- module check constraint (the 9 existing modules keep working).
-- Applying this before the new code ships does not change live
-- production behaviour.
-- ---------------------------------------------------------------------------

-- B1. The 10th toggleable module ---------------------------------------------
alter table public.organization_module_access
  drop constraint if exists organization_module_access_module_check;
alter table public.organization_module_access
  add constraint organization_module_access_module_check
  check (module in (
    'pos.sell',
    'medicines.manage',
    'inventory.manage',
    'purchases.manage',
    'suppliers.manage',
    'customers.manage',
    'expenses.manage',
    'reports.view',
    'prescriptions.manage',
    'appointments.manage'
  ));

-- B2. Access helper (Owner always; Manager default ON; Staff default OFF;
--     a stored Owner toggle is the authority for Manager/Staff) --------------
create or replace function public.can_access_appointments(
  p_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case public.organization_role(p_organization_id)
    when 'owner' then true
    when 'manager' then coalesce(
      (
        select a.enabled
        from public.organization_module_access a
        where a.organization_id = p_organization_id
          and a.role = 'manager'
          and a.module = 'appointments.manage'
      ),
      true
    )
    when 'staff' then coalesce(
      (
        select a.enabled
        from public.organization_module_access a
        where a.organization_id = p_organization_id
          and a.role = 'staff'
          and a.module = 'appointments.manage'
      ),
      false
    )
    else false
  end;
$$;

revoke all on function public.can_access_appointments(uuid) from public;
revoke all on function public.can_access_appointments(uuid) from anon;
grant execute on function public.can_access_appointments(uuid) to authenticated;

-- B3. Appointments table ------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null
    references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  patient_name text not null
    check (char_length(btrim(patient_name)) between 1 and 200),
  patient_phone text
    check (patient_phone is null or char_length(patient_phone) <= 30),
  doctor_name text
    check (doctor_name is null or char_length(doctor_name) <= 200),
  note text
    check (note is null or char_length(note) <= 1000),
  appointment_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'done', 'cancelled', 'no_show')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_appointments_organization_id
  on public.appointments (organization_id);
create index if not exists idx_appointments_org_at
  on public.appointments (organization_id, appointment_at);
create index if not exists idx_appointments_org_status_at
  on public.appointments (organization_id, status, appointment_at);

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

-- Row Level Security: only members the Owner's switch allows (helper
-- above) may read or write. Delete is Owner/Manager only, and only
-- while their switch is on; the app itself never deletes —
-- cancelling is a status change.
alter table public.appointments enable row level security;

drop policy if exists "appointments_select_module" on public.appointments;
create policy "appointments_select_module"
  on public.appointments
  for select to authenticated
  using (public.can_access_appointments(organization_id));

drop policy if exists "appointments_insert_module" on public.appointments;
create policy "appointments_insert_module"
  on public.appointments
  for insert to authenticated
  with check (
    public.can_access_appointments(organization_id)
    and created_by = auth.uid()
  );

drop policy if exists "appointments_update_module" on public.appointments;
create policy "appointments_update_module"
  on public.appointments
  for update to authenticated
  using (public.can_access_appointments(organization_id))
  with check (public.can_access_appointments(organization_id));

drop policy if exists "appointments_delete_owner_manager" on public.appointments;
create policy "appointments_delete_owner_manager"
  on public.appointments
  for delete to authenticated
  using (
    public.can_access_appointments(organization_id)
    and public.organization_role(organization_id) in ('owner', 'manager')
  );
