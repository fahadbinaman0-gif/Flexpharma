-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0013: remove_demo_data must also remove
-- demo-only sales and purchases
-- ---------------------------------------------------------------------------
-- Migration 0012 fixed the ledger-guard block, but removing demo data
-- still failed after a demo sale (seen live 2026-11-29):
--   ERROR 23503: delete on "inventory_batches" violates FK
--   "sale_items_batch_id_fkey" — the test sale's sale_items rows
--   still reference the demo batch (medicine_id / batch_id are
--   ON DELETE RESTRICT on sale_items).
--
-- Fix: before the medicines/batches are deleted, remove the records
-- of sales and purchases whose items are ALL demo medicines of this
-- pharmacy (payments, then items, then the sale/purchase rows —
-- sale_items cascade from sales, but the items are deleted
-- explicitly so the order is obvious). These are throwaway test
-- records, and the sale in question was already reversed, so no
-- money is owed.
--
-- A sale or purchase that mixes demo and real medicines is NOT
-- touched: its real items keep blocking the delete, which is
-- correct — real business records are never silently removed.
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
  -- Demo-only sales (every item is a demo medicine of this pharmacy):
  -- payments, then items, then the sales themselves.
  delete from public.payments
  where reference_type = 'sale'
    and reference_id in (
      select s.id from public.sales s
      where s.organization_id = p_organization_id
        and not exists (
          select 1 from public.sale_items si
          where si.sale_id = s.id
            and si.medicine_id not in (
              select m.id from public.medicines m
              where m.organization_id = p_organization_id
                and m.data_source = 'demo'
            )
        )
    );
  delete from public.sale_items
  where sale_id in (
    select s.id from public.sales s
    where s.organization_id = p_organization_id
      and not exists (
        select 1 from public.sale_items si
        where si.sale_id = s.id
          and si.medicine_id not in (
            select m.id from public.medicines m
            where m.organization_id = p_organization_id
              and m.data_source = 'demo'
          )
      )
  );
  delete from public.sales
  where organization_id = p_organization_id
    and not exists (
      select 1 from public.sale_items si
      where si.sale_id = sales.id
        and si.medicine_id not in (
          select m.id from public.medicines m
          where m.organization_id = p_organization_id
            and m.data_source = 'demo'
        )
    );
  -- Demo-only purchases, same order.
  delete from public.payments
  where reference_type = 'purchase'
    and reference_id in (
      select p.id from public.purchases p
      where p.organization_id = p_organization_id
        and not exists (
          select 1 from public.purchase_items pi
          where pi.purchase_id = p.id
            and pi.medicine_id not in (
              select m.id from public.medicines m
              where m.organization_id = p_organization_id
                and m.data_source = 'demo'
            )
        )
    );
  delete from public.purchase_items
  where purchase_id in (
    select p.id from public.purchases p
    where p.organization_id = p_organization_id
      and not exists (
        select 1 from public.purchase_items pi
        where pi.purchase_id = p.id
          and pi.medicine_id not in (
            select m.id from public.medicines m
            where m.organization_id = p_organization_id
              and m.data_source = 'demo'
          )
      )
  );
  delete from public.purchases
  where organization_id = p_organization_id
    and not exists (
      select 1 from public.purchase_items pi
      where pi.purchase_id = purchases.id
        and pi.medicine_id not in (
          select m.id from public.medicines m
          where m.organization_id = p_organization_id
            and m.data_source = 'demo'
        )
    );
  -- Then the demo stock itself: movements, batches, medicines.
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
