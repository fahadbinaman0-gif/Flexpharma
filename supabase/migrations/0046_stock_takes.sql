-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0046: stock takes (shelf counting)
-- ---------------------------------------------------------------------------
-- Owner request (2026-12-11, from PharmaTrack screenshots): "Stock
-- take — Count one shelf at a time. Your count saves as you go.
-- Check your stock against the shelf and fix differences."
--
-- A stock take is a SESSION: the shopkeeper adds medicines by
-- search, counts PER BATCH (batch no + expiry shown, counted
-- quantity entered per batch), and the draft saves as they go so
-- they can leave and resume. Applying posts one adjustment per
-- batch whose counted quantity differs from the system quantity,
-- through the EXISTING adjust_stock() RPC with reason
-- 'count_correction' (migration 0043) — this migration adds no new
-- way to move stock, so movement history stays the single ledger.
--
-- system_qty on each item is a SNAPSHOT of quantity_on_hand when
-- the batch was added to the count. At apply time the adjustment
-- delta is (counted - snapshot), posted against the batch's
-- CURRENT quantity: sales recorded while counting was in progress
-- are legitimate movements and must not be undone by the count.
-- A batch whose current quantity + delta would go below zero is
-- skipped and reported (it needs a recount) — the movement
-- trigger would refuse it anyway.
--
-- Access follows the Owner's Inventory module switch (migration
-- 0027): Owner always, Manager default ON, Staff default OFF; a
-- stored toggle is the authority. The helper
-- can_access_stock_takes() enforces the same rule in RLS. Applying
-- additionally passes through adjust_stock(), which is Owner /
-- Manager only in the database — Staff who are switched ON can
-- count, but an Owner or Manager applies.
--
-- Purely additive: two new tables and a new helper function.
-- Applying this before the new code ships does not change live
-- production behaviour.
-- ---------------------------------------------------------------------------

-- 1. Access helper (Owner always; Manager default ON; Staff default
--    OFF; a stored Owner toggle is the authority for Manager/Staff)
create or replace function public.can_access_stock_takes(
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
          and a.module = 'inventory.manage'
      ),
      true
    )
    when 'staff' then coalesce(
      (
        select a.enabled
        from public.organization_module_access a
        where a.organization_id = p_organization_id
          and a.role = 'staff'
          and a.module = 'inventory.manage'
      ),
      false
    )
    else false
  end;
$$;

revoke all on function public.can_access_stock_takes(uuid) from public;
revoke all on function public.can_access_stock_takes(uuid) from anon;
grant execute on function public.can_access_stock_takes(uuid) to authenticated;

-- 2. Stock-take sessions -----------------------------------------------------
-- status: 'draft' (counting, counts save as you go) -> 'completed'
-- (applied; a read-only record). Discarding DELETES a draft — no
-- stock is touched and no record is kept. The draft -> completed
-- transition is claimed with a conditional UPDATE in the app, so
-- applying twice is impossible even with a double tap.
create table if not exists public.stock_takes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null
    references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  name text
    check (name is null or char_length(btrim(name)) between 1 and 120),
  note text
    check (note is null or char_length(note) <= 1000),
  status text not null default 'draft'
    check (status in ('draft', 'completed')),
  -- Plain-language record of batches skipped or failed at apply
  -- time (changed since counting / would go below zero / RPC
  -- error), so the completed record is honest about what did NOT
  -- get adjusted. Null when everything applied cleanly.
  apply_note text
    check (apply_note is null or char_length(apply_note) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  completed_by uuid references auth.users (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stock_takes_organization_id
  on public.stock_takes (organization_id);
create index if not exists idx_stock_takes_org_created
  on public.stock_takes (organization_id, created_at desc);

drop trigger if exists trg_stock_takes_updated_at on public.stock_takes;
create trigger trg_stock_takes_updated_at
  before update on public.stock_takes
  for each row execute function public.set_updated_at();

alter table public.stock_takes enable row level security;

drop policy if exists "stock_takes_select_module" on public.stock_takes;
create policy "stock_takes_select_module"
  on public.stock_takes
  for select to authenticated
  using (public.can_access_stock_takes(organization_id));

drop policy if exists "stock_takes_insert_module" on public.stock_takes;
create policy "stock_takes_insert_module"
  on public.stock_takes
  for insert to authenticated
  with check (
    public.can_access_stock_takes(organization_id)
    and created_by = auth.uid()
  );

drop policy if exists "stock_takes_update_module" on public.stock_takes;
create policy "stock_takes_update_module"
  on public.stock_takes
  for update to authenticated
  using (public.can_access_stock_takes(organization_id))
  with check (public.can_access_stock_takes(organization_id));

-- Discard deletes the draft (items cascade). Anyone who may count
-- may discard a draft; a completed record can never be deleted
-- through the app, and RLS refuses it here too.
drop policy if exists "stock_takes_delete_draft" on public.stock_takes;
create policy "stock_takes_delete_draft"
  on public.stock_takes
  for delete to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and status = 'draft'
  );

-- 3. Counted batches ---------------------------------------------------------
-- One row per batch in the count. medicine_label / batch_no /
-- expiry_date are display snapshots so the completed record stays
-- readable even if the batch is later removed (batch_id then goes
-- null). system_qty is the snapshot described in the header.
-- counted_qty is null until the shopkeeper enters a count.
-- applied_delta records what applying actually posted for this
-- batch (null = not applied: no variance, skipped, or failed —
-- apply_note on the session says which).
create table if not exists public.stock_take_items (
  id uuid primary key default gen_random_uuid(),
  stock_take_id uuid not null
    references public.stock_takes (id) on delete cascade,
  organization_id uuid not null
    references public.organizations (id) on delete cascade,
  medicine_id uuid references public.medicines (id) on delete set null,
  batch_id uuid references public.inventory_batches (id) on delete set null,
  medicine_label text not null
    check (char_length(btrim(medicine_label)) between 1 and 300),
  batch_no text not null default '',
  expiry_date date,
  system_qty integer not null,
  counted_qty integer
    check (counted_qty is null or counted_qty >= 0),
  applied_delta integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stock_take_id, batch_id)
);

create index if not exists idx_stock_take_items_take
  on public.stock_take_items (stock_take_id);
create index if not exists idx_stock_take_items_org
  on public.stock_take_items (organization_id);

drop trigger if exists trg_stock_take_items_updated_at
  on public.stock_take_items;
create trigger trg_stock_take_items_updated_at
  before update on public.stock_take_items
  for each row execute function public.set_updated_at();

alter table public.stock_take_items enable row level security;

drop policy if exists "stock_take_items_select_module"
  on public.stock_take_items;
create policy "stock_take_items_select_module"
  on public.stock_take_items
  for select to authenticated
  using (public.can_access_stock_takes(organization_id));

-- Insert/update/delete only while the parent session is still a
-- draft in the same organization: a completed record is frozen.
drop policy if exists "stock_take_items_insert_draft"
  on public.stock_take_items;
create policy "stock_take_items_insert_draft"
  on public.stock_take_items
  for insert to authenticated
  with check (
    public.can_access_stock_takes(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  );

drop policy if exists "stock_take_items_update_draft"
  on public.stock_take_items;
create policy "stock_take_items_update_draft"
  on public.stock_take_items
  for update to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  )
  with check (public.can_access_stock_takes(organization_id));


drop policy if exists "stock_take_items_delete_draft"
  on public.stock_take_items;
create policy "stock_take_items_delete_draft"
  on public.stock_take_items
  for delete to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  );

-- 4. Record what applying posted ---------------------------------------------
-- Item rows freeze when the session completes (policies above), so
-- the app cannot write applied_delta with a plain UPDATE after
-- claiming the transition. This narrow function is the only way:
-- it sets applied_delta once, on an item of a completed session
-- the caller may access, and touches nothing else.
create or replace function public.record_stock_take_applied(
  p_item_id uuid,
  p_delta integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.stock_take_items%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_item from public.stock_take_items where id = p_item_id;
  if not found then
    raise exception 'Stock take item not found';
  end if;
  if not public.can_access_stock_takes(v_item.organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_item.applied_delta is not null then
    raise exception 'Applied delta already recorded';
  end if;
  if not exists (
    select 1 from public.stock_takes st
    where st.id = v_item.stock_take_id
      and st.status = 'completed'
  ) then
    raise exception 'Stock take is not completed';
  end if;
  update public.stock_take_items
    set applied_delta = p_delta
    where id = p_item_id;
end;
$$;

revoke all on function public.record_stock_take_applied(uuid, integer)
  from public;
revoke all on function public.record_stock_take_applied(uuid, integer)
  from anon;
grant execute on function public.record_stock_take_applied(uuid, integer)
  to authenticated;

