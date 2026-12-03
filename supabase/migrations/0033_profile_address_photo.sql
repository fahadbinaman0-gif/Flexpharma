-- Flexpharma — Migration 0033: personal address + profile photo
--
-- WHY: Settings → My account (migration 0032) has name, phone, date
-- of birth and gender. The Owner asked (2026-12-03) for whatever else
-- other platforms normally have in a personal profile: a profile
-- photo and an address. Both are optional and nullable, so no
-- backfill is needed and no existing row changes.
--
-- The photo is stored in a public Supabase Storage bucket
-- ("avatars") — one file per user, at <user-id>/avatar.<ext> — and
-- only its public URL is kept on profiles.avatar_url. The bucket is
-- public so the top bar can show the photo with a plain <img>; writes
-- are locked to the signed-in user's own folder by the policies
-- below. The drop-if-exists + create pattern keeps the migration
-- re-runnable.

alter table public.profiles
  add column if not exists address text;

alter table public.profiles
  add column if not exists avatar_url text;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars_read" on storage.objects;
create policy "avatars_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_upload_own" on storage.objects;
create policy "avatars_upload_own" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
