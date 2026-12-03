-- Flexpharma — Migration 0032: personal profile fields on profiles
--
-- WHY: Settings → My account only lets the signed-in user edit their
-- display name. The Owner asked (2026-12-03) for date of birth, gender
-- (male / female) and phone there too. The profiles table already has
-- a nullable phone column (filled by the handle_new_user trigger from
-- auth metadata, never shown in the UI until now); date_of_birth and
-- gender are new nullable columns. Both are optional — a user may
-- leave them blank — so no backfill is needed and no existing row
-- changes. The gender check keeps the stored value to exactly the two
-- options the form offers.
--
-- No RLS change: profiles_select_own / profiles_update_own are
-- row-level (migration 0001), so the new columns are covered by the
-- same own-row policies. No new function, so no EXECUTE revokes.

alter table public.profiles
  add column if not exists date_of_birth date;

alter table public.profiles
  add column if not exists gender text
    check (gender is null or gender in ('male', 'female'));
