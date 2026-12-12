-- ---------------------------------------------------------------------------
-- 0043 — Reason-coded stock adjustments
-- ---------------------------------------------------------------------------
-- Every manual stock adjustment must now carry a REASON, chosen from a
-- fixed list (damage, theft, expiry write-off, count correction,
-- other), so the owner can see WHY stock changed, not just that it
-- changed. The reason is stored on the stock_movements ledger row
-- itself, next to the type and note, and shown in the batch movement
-- history.
--
--   * adjustment_reason is NULLABLE: adjustments made before this
--     change have no reason, and the UI shows those as "Not
--     recorded" — no reason is ever invented for an old row.
--   * The CHECK keeps the list fixed: free text cannot sneak in, so
--     reports stay categorised. An "other" adjustment may still carry
--     a short optional note (the existing note column).
--   * The reason is required at the point of adjustment: the
--     adjust_stock() RPC raises when it is missing or outside the
--     list, and the app validates it again in Zod before calling the
--     RPC. Purchase / sale / return movements never set a reason —
--     their reason is not applicable, and the history shows "—" for
--     them.
--   * adjust_stock() gains a fifth parameter, so the old 4-argument
--     signature is dropped first (CREATE OR REPLACE cannot change an
--     argument list). The grant is re-applied after the drop, exactly
--     as migration 0005 did.
-- ---------------------------------------------------------------------------

alter table public.stock_movements
  add column if not exists adjustment_reason text
    check (
      adjustment_reason is null
      or adjustment_reason in (
        'damage', 'theft', 'expiry', 'count_correction', 'other'
      )
    );

drop function if exists public.adjust_stock(uuid, text, integer, text);

create or replace function public.adjust_stock(
  p_batch_id uuid,
  p_type text,
  p_quantity integer,
  p_note text default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_batch public.inventory_batches%rowtype;
  v_role text;
  v_qty_change integer;
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_type not in ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRED') then
    raise exception 'Invalid adjustment type';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be more than zero';
  end if;
  -- The reason is required for every manual adjustment and must come
  -- from the fixed list — it is the audit trail for why stock moved.
  if p_reason is null
    or p_reason not in ('damage', 'theft', 'expiry', 'count_correction', 'other') then
    raise exception 'A reason is required for a stock adjustment';
  end if;

  select * into v_batch from public.inventory_batches where id = p_batch_id;
  if not found then
    raise exception 'Batch not found';
  end if;
  v_role := public.organization_role(v_batch.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  v_qty_change := case when p_type = 'ADJUSTMENT_IN' then p_quantity else -p_quantity end;

  insert into public.stock_movements (
    organization_id, branch_id, batch_id, medicine_id,
    type, qty_change, reference_type, reference_id, note, created_by,
    adjustment_reason
  ) values (
    v_batch.organization_id, v_batch.branch_id, v_batch.id, v_batch.medicine_id,
    p_type, v_qty_change, 'batch', v_batch.id, nullif(btrim(coalesce(p_note, '')), ''), v_user_id,
    p_reason
  ) returning id into v_movement_id;

  return v_movement_id;
end;
$$;

revoke all on function public.adjust_stock(uuid, text, integer, text, text) from public;
grant execute on function public.adjust_stock(uuid, text, integer, text, text) to authenticated;
