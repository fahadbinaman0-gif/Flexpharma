-- ===========================================================================
-- Flexpharma — migration 0056: "Bring again / আবার আনতে হবে" list
-- ===========================================================================
-- HOW TO APPLY (Fahad, by hand — this file is NOT applied by the agent):
--   1. Paste this WHOLE file verbatim into the Supabase SQL Editor and run
--      it once. Turn Intellisense OFF first (it can mangle a long paste).
--   2. Deploy the matching app build in the SAME window (or deploy first:
--      the app degrades gracefully until this lands — the Restock list
--      reads as empty and POS taps get a friendly "could not save"
--      message, nothing breaks).
--
-- What this adds (owner request 2027-01-01): one shared list per pharmacy
-- of finished / low medicines to bring again. POS staff add with one tap
-- (out-of-stock row, low-stock row, or a search that found nothing); the
-- list shows in Purchases → Restock planner, where whoever manages
-- purchases ticks items Brought or removes them, and can turn the list
-- into a purchase draft.
--
-- Access model (mirrors migration 0055 helpers — can_use_module +
-- organization_usable, so the Owner's module switches and the
-- subscription lock with an extra 7 days are enforced in the database,
-- not only in the app):
--   SELECT : pos.sell OR purchases.manage (counter staff may see what is
--            already on the list; purchases staff manage it)
--   INSERT : pos.sell OR purchases.manage, created_by must be the caller
--            (staff at the counter can add a finished medicine)
--   UPDATE : purchases.manage only (tick Brought, qty note, note)
--   DELETE : purchases.manage only (remove from the list)
-- All four also require a usable subscription. Owner always passes
-- can_use_module; manager/staff follow the Owner's module switches
-- (staff default: pos.sell ON, purchases.manage OFF).
--
-- medicine_id is nullable with ON DELETE SET NULL and medicine_name is a
-- snapshot, so a typed name from a failed POS search (no medicine row
-- yet) and a later-deleted medicine both keep a readable list entry.
-- A partial unique index keeps ONE pending row per medicine per
-- pharmacy; typed names (medicine_id null) are de-duplicated in the app
-- by normalised name. Brought rows stay as history and never block
-- adding the same medicine again later.
--
-- Purely additive: one new table + indexes + policies. No existing table,
-- policy or function changes, so applying this before the app build
-- ships does not change live production behaviour. Idempotent-ish
-- (if not exists / drop policy if exists) so a re-paste after a partial
-- failure is safe. The whole file runs in one transaction.
-- ===========================================================================

begin;

create table if not exists public.bring_again_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null
    references public.organizations (id) on delete cascade,
  medicine_id uuid
    references public.medicines (id) on delete set null,
  -- Snapshot of the name at add time (typed names have no medicine row).
  medicine_name text not null
    check (char_length(btrim(medicine_name)) between 1 and 200),
  note text check (note is null or char_length(note) <= 500),
  -- Optional "how many to bring" note; never stock, never money.
  qty_note integer check (qty_note is null or (qty_note > 0 and qty_note <= 100000)),
  status text not null default 'pending'
    check (status in ('pending', 'brought')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  brought_at timestamptz,
  check (
    (status = 'brought' and brought_at is not null)
    or (status = 'pending' and brought_at is null)
  )
);

-- One pending row per medicine per pharmacy (typed names excluded:
-- medicine_id is null there, the app de-duplicates those by name).
create unique index if not exists bring_again_items_pending_medicine_unique
  on public.bring_again_items (organization_id, medicine_id)
  where status = 'pending' and medicine_id is not null;

-- The Restock list read: pending items of one pharmacy, oldest first.
create index if not exists bring_again_items_org_status_created_idx
  on public.bring_again_items (organization_id, status, created_at);

alter table public.bring_again_items enable row level security;

-- No anon access at all; authenticated gets only what RLS allows below.
revoke all on table public.bring_again_items from public, anon;
grant select, insert, update, delete
  on table public.bring_again_items to authenticated;

drop policy if exists "bring_again_items_select" on public.bring_again_items;
create policy "bring_again_items_select" on public.bring_again_items
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'pos.sell')
      or public.can_use_module(organization_id, 'purchases.manage')
    )
    and public.organization_usable(organization_id)
  );

drop policy if exists "bring_again_items_insert" on public.bring_again_items;
create policy "bring_again_items_insert" on public.bring_again_items
  for insert to authenticated
  with check (
    (
      public.can_use_module(organization_id, 'pos.sell')
      or public.can_use_module(organization_id, 'purchases.manage')
    )
    and public.organization_usable(organization_id)
    and created_by = auth.uid()
    -- A linked medicine must belong to the same pharmacy (the FK alone
    -- would allow pointing at another pharmacy's medicine row).
    and (
      medicine_id is null
      or exists (
        select 1 from public.medicines m
        where m.id = medicine_id
          and m.organization_id = organization_id
      )
    )
  );

drop policy if exists "bring_again_items_update" on public.bring_again_items;
create policy "bring_again_items_update" on public.bring_again_items
  for update to authenticated
  using (
    public.can_use_module(organization_id, 'purchases.manage')
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_use_module(organization_id, 'purchases.manage')
    and public.organization_usable(organization_id)
    and (
      medicine_id is null
      or exists (
        select 1 from public.medicines m
        where m.id = medicine_id
          and m.organization_id = organization_id
      )
    )
  );

drop policy if exists "bring_again_items_delete" on public.bring_again_items;
create policy "bring_again_items_delete" on public.bring_again_items
  for delete to authenticated
  using (
    public.can_use_module(organization_id, 'purchases.manage')
    and public.organization_usable(organization_id)
  );

commit;
