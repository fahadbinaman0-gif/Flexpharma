-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0049: editable plan prices (owner, 2026-12-19)
-- ---------------------------------------------------------------------------
-- "Plan prices gulo edit kora jabe ... edit korle sobjaygay edited
-- price update hoye jabe."
--
--   * One platform_settings row per plan (plan_price_starter, …),
--     seeded with today's prices (499 / 799 / 1499 / 2499). Business
--     keeps its "from" meaning in the app; the row is the starting
--     price.
--   * update_platform_setting() now also accepts the four price
--     keys (whole taka, 1–100,000), upserts the row, and writes the
--     change to the audit log like every other setting.
--   * get_plan_prices() is a public read (anon + authenticated) of
--     ONLY the four price rows, so the landing / pricing pages show
--     the edited price signed-out. No other setting is exposed.
--   * A price change applies to NEW payments only: paid
--     subscriptions and past payment rows are never touched.
--   * The app falls back to its built-in PLANS prices when a row or
--     this RPC is missing, so deploying code before this migration
--     is safe.
-- ---------------------------------------------------------------------------

insert into public.platform_settings (key, value) values
  ('plan_price_starter', '499'::jsonb),
  ('plan_price_standard', '799'::jsonb),
  ('plan_price_professional', '1499'::jsonb),
  ('plan_price_business', '2499'::jsonb)
on conflict (key) do nothing;

-- Public read of just the plan prices.
create or replace function public.get_plan_prices()
returns table (
  key text,
  value jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select s.key, s.value
  from public.platform_settings s
  where s.key in (
    'plan_price_starter',
    'plan_price_standard',
    'plan_price_professional',
    'plan_price_business'
  );
$$;

revoke all on function public.get_plan_prices() from public;
grant execute on function public.get_plan_prices() to anon, authenticated;

-- update_platform_setting(): same as migration 0010, plus the four
-- price keys (upsert, so a missing seed row heals itself).
create or replace function public.update_platform_setting(
  p_key text,
  p_value jsonb
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_int integer;
begin
  if v_admin_id is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  v_int := (p_value::text)::integer;
  if p_key = 'trial_days' then
    if v_int < 1 or v_int > 90 then
      raise exception 'Trial days must be between 1 and 90';
    end if;
  elsif p_key = 'subscription_period_days' then
    if v_int < 1 or v_int > 365 then
      raise exception 'Subscription period must be between 1 and 365 days';
    end if;
  elsif p_key in (
    'plan_price_starter',
    'plan_price_standard',
    'plan_price_professional',
    'plan_price_business'
  ) then
    if v_int < 1 or v_int > 100000 then
      raise exception 'Plan price must be between 1 and 100000 taka';
    end if;
  else
    raise exception 'Unknown platform setting';
  end if;
  insert into public.platform_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), v_admin_id)
  on conflict (key) do update
    set value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by;
  perform public.log_platform_audit(
    'platform_setting.updated', 'platform_setting', null,
    jsonb_build_object('key', p_key, 'value', p_value)
  );
  return p_key;
end;
$$;

revoke all on function public.update_platform_setting(text, jsonb) from public;
grant execute on function public.update_platform_setting(text, jsonb) to authenticated;
