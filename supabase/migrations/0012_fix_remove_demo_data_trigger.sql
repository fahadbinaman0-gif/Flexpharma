-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0012: remove_demo_data must bypass the
-- append-only ledger guard
-- ---------------------------------------------------------------------------
-- Migration 0011 deleted in FK-safe order (movements, batches,
-- medicines) but the DELETE of stock_movements still failed: the
-- ledger has a BEFORE UPDATE OR DELETE trigger
-- (trg_movements_no_update) that raises 'stock movements are
-- append-only and cannot be changed'. The "Remove demo data" button
-- therefore still silently did nothing (seen live 2026-11-29).
--
-- Fix: the function disables that one trigger for the duration of
-- its own transaction, deletes the demo rows, and re-enables it.
-- The disable is transactional — any failure rolls it back — and it
-- is visible only to this session while the transaction runs, so
-- real sales in other sessions keep the append-only guard.
-- ---------------------------------------------------------------------------

create or replace function public.remove_demo_data(p_organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_removed integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  alter table public.stock_movements
    disable trigger trg_movements_no_update;
  delete from public.stock_movements
  where batch_id in (
    select b.id from public.inventory_batches b
    where b.medicine_id in (
      select m.id from public.medicines m
      where m.organization_id = p_organization_id
        and m.data_source = 'demo'
    )
  );
  delete from public.inventory_batches
  where medicine_id in (
    select m.id from public.medicines m
    where m.organization_id = p_organization_id
      and m.data_source = 'demo'
  );
  delete from public.medicines
    where organization_id = p_organization_id
      and data_source = 'demo';
  alter table public.stock_movements
    enable trigger trg_movements_no_update;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.remove_demo_data(uuid) from public;
grant execute on function public.remove_demo_data(uuid) to authenticated;
