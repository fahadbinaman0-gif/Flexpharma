-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0011: fix remove_demo_data (FK-safe order)
-- ---------------------------------------------------------------------------
-- remove_demo_data() deleted demo medicines first — but batches
-- reference medicines ON DELETE RESTRICT and stock movements reference
-- batches, so the DELETE always failed with a foreign-key error and
-- the "Remove demo data" button silently did nothing (seen live
-- 2026-11-29: tapped repeatedly, 12 demo medicines stayed).
--
-- Fixed order: stock movements for the demo batches, then the demo
-- batches, then the demo medicines. Sale/purchase items are NOT
-- deleted: a demo medicine that was ever sold or bought keeps
-- blocking the delete, which is correct — financial records are
-- never silently removed.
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
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.remove_demo_data(uuid) from public;
grant execute on function public.remove_demo_data(uuid) to authenticated;
