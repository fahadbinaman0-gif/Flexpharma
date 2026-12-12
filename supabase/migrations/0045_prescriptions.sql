-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0045: prescriptions module
-- ---------------------------------------------------------------------------
-- Owner-approved design (2026-12-11): a prescription is a PHOTO of the
-- paper prescription plus a few typed fields (patient name, patient
-- phone, doctor name, optional note, optional refill days). No
-- diagnosis field and no typed medicine lines in v1.
--
-- Refill reminder: refill_due_date is a GENERATED column
-- (prescription_date + refill_days), so the due date can never drift
-- from the two values it is computed from. The app sets
-- prescription_date to today in Asia/Dhaka when the photo is saved.
--
-- Privacy: prescription photos are sensitive patient data.
--   * The storage bucket "prescriptions" is PRIVATE (unlike the
--     public "avatars" bucket) — photos are shown only through
--     short-lived signed URLs the server creates after a permission
--     check.
--   * Access follows the Owner's module switch (migration 0027):
--     "prescriptions" is the 9th toggleable module. Defaults:
--     Owner always, Manager ON, Staff OFF. The helper
--     can_access_prescriptions() enforces the same rule in RLS for
--     both the table and the storage objects, so a switched-off role
--     cannot read patient data even by calling the API directly.
--   * Object paths are <organization_id>/<prescription_id>.<ext>, so
--     the first folder is the tenant scope the storage policies check.
--
-- Purely additive: a new table, a new private bucket, a new helper
-- function, and a WIDER module check constraint (the 8 existing
-- modules keep working). Applying this before the new code ships
-- does not change live production behaviour.
-- ---------------------------------------------------------------------------

-- 1. The 9th toggleable module ---------------------------------------------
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
    'prescriptions.manage'
  ));

-- 2. Access helper (Owner always; Manager default ON; Staff default OFF;
--    a stored Owner toggle is the authority for Manager/Staff) --------------
create or replace function public.can_access_prescriptions(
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
          and a.module = 'prescriptions.manage'
      ),
      true
    )
    when 'staff' then coalesce(
      (
        select a.enabled
        from public.organization_module_access a
        where a.organization_id = p_organization_id
          and a.role = 'staff'
          and a.module = 'prescriptions.manage'
      ),
      false
    )
    else false
  end;
$$;

revoke all on function public.can_access_prescriptions(uuid) from public;
revoke all on function public.can_access_prescriptions(uuid) from anon;
grant execute on function public.can_access_prescriptions(uuid) to authenticated;

-- 3. Prescriptions table -----------------------------------------------------
create table if not exists public.prescriptions (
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
  photo_path text,
  prescription_date date not null default current_date,
  refill_days integer
    check (refill_days is null or refill_days between 1 and 365),
  refill_due_date date generated always as (
    case
      when refill_days is null then null
      else prescription_date + refill_days
    end
  ) stored,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prescriptions_organization_id
  on public.prescriptions (organization_id);
create index if not exists idx_prescriptions_org_created
  on public.prescriptions (organization_id, created_at desc);
create index if not exists idx_prescriptions_org_phone
  on public.prescriptions (organization_id, patient_phone);
create index if not exists idx_prescriptions_org_due
  on public.prescriptions (organization_id, refill_due_date);

drop trigger if exists trg_prescriptions_updated_at on public.prescriptions;
create trigger trg_prescriptions_updated_at
  before update on public.prescriptions
  for each row execute function public.set_updated_at();

-- Row Level Security: only members the Owner's switch allows (helper
-- above) may read or write. Delete is Owner/Manager only, and only
-- while their switch is on.
alter table public.prescriptions enable row level security;

drop policy if exists "prescriptions_select_module" on public.prescriptions;
create policy "prescriptions_select_module"
  on public.prescriptions
  for select to authenticated
  using (public.can_access_prescriptions(organization_id));

drop policy if exists "prescriptions_insert_module" on public.prescriptions;
create policy "prescriptions_insert_module"
  on public.prescriptions
  for insert to authenticated
  with check (
    public.can_access_prescriptions(organization_id)
    and created_by = auth.uid()
  );

drop policy if exists "prescriptions_update_module" on public.prescriptions;
create policy "prescriptions_update_module"
  on public.prescriptions
  for update to authenticated
  using (public.can_access_prescriptions(organization_id))
  with check (public.can_access_prescriptions(organization_id));

drop policy if exists "prescriptions_delete_owner_manager" on public.prescriptions;
create policy "prescriptions_delete_owner_manager"
  on public.prescriptions
  for delete to authenticated
  using (
    public.can_access_prescriptions(organization_id)
    and public.organization_role(organization_id) in ('owner', 'manager')
  );

-- 4. Private storage bucket for prescription photos -------------------------
-- 10 MB limit and image-only mime types are enforced by Storage itself;
-- the app downscales phone photos before upload and validates again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'prescriptions',
  'prescriptions',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage policies: the first path folder is the organization id; the
-- same module-switch helper decides. The CASE guard keeps a malformed
-- folder name from ever reaching the uuid cast.
drop policy if exists "prescriptions_photo_read" on storage.objects;
create policy "prescriptions_photo_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'prescriptions'
    and case
      when (storage.foldername(name))[1] ~
        '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.can_access_prescriptions(
        ((storage.foldername(name))[1])::uuid
      )
      else false
    end
  );

drop policy if exists "prescriptions_photo_upload" on storage.objects;
create policy "prescriptions_photo_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'prescriptions'
    and case
      when (storage.foldername(name))[1] ~
        '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.can_access_prescriptions(
        ((storage.foldername(name))[1])::uuid
      )
      else false
    end
  );

-- Delete: the uploader may remove their own object (cleanup when the
-- row insert fails after an upload); otherwise Owner/Manager with the
-- switch on (the delete-prescription flow).
drop policy if exists "prescriptions_photo_delete" on storage.objects;
create policy "prescriptions_photo_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'prescriptions'
    and (
      owner = auth.uid()
      or case
        when (storage.foldername(name))[1] ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then public.can_access_prescriptions(
            ((storage.foldername(name))[1])::uuid
          )
          and public.organization_role(
            ((storage.foldername(name))[1])::uuid
          ) in ('owner', 'manager')
        else false
      end
    )
  );
