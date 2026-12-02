-- 0018_phase12_branches.sql — Branch management (Phase 12).
--
-- Sets the default branch for a pharmacy. There is exactly one default
-- branch per pharmacy (partial unique index idx_branches_one_default_per_org
-- from migration 0001), so the old default must be cleared in the SAME
-- transaction as the new one is set — two separate client updates could
-- leave the pharmacy with no default branch at all.
--
-- Callable by design (like the Phase 11 RPCs): revoke from public, grant
-- to authenticated, with the role gate INSIDE the function. Internal-only
-- trigger functions are the ones that get revoked from authenticated too
-- (migration 0016) — this one is not a trigger function.

create or replace function public.set_default_branch(p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select organization_id into v_organization_id
  from public.branches
  where id = p_branch_id;

  if v_organization_id is null then
    raise exception 'Branch not found in your pharmacy.' using errcode = '42501';
  end if;

  if public.organization_role(v_organization_id) not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  update public.branches
  set is_default = false, updated_at = now()
  where organization_id = v_organization_id and is_default;

  update public.branches
  set is_default = true, updated_at = now()
  where id = p_branch_id;
end;
$$;

revoke all on function public.set_default_branch(uuid) from public;
grant execute on function public.set_default_branch(uuid) to authenticated;
