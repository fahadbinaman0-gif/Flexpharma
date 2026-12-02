-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0030: admin subscription end date + fix the
-- dead duration settings + close the catalog RPC privilege gap
-- ---------------------------------------------------------------------------
-- WHY (three things, one migration — all of them are admin controls over
-- how long a pharmacy may use the software):
--   1. NEW: set_subscription_end() — the platform admin can change ONE
--      pharmacy's subscription end date (extend or shorten) from the
--      Developer Panel. Trial subscriptions change trial_ends_at, paid
--      ones change current_period_end. The pharmacy stays usable through
--      the whole chosen day (Dhaka time): the end is 23:59:59 on that
--      day, not midnight at its start. Every change is written to the
--      audit log. Only 'trial' or 'active' subscriptions can be changed.
--   2. BUG FIX: the Settings page lets the admin change trial_days and
--      subscription_period_days, but NOTHING ever read those settings —
--      the trial trigger hardcoded 14 days and verify hardcoded 30 days.
--      Changing a setting did nothing. Both now read the setting
--      (falling back to 14 / 30), so the Settings page finally does
--      what it says. Found 2026-12-01 while building (1).
--   3. SECURITY FIX (re-check finding, 2026-12-01): migrations
--      0026/0028/0029 revoked the catalog functions from PUBLIC only,
--      but Supabase grants EXECUTE on new functions directly to anon,
--      authenticated and service_role — a PUBLIC-only revoke does not
--      remove those grants (the migration 0015/0016 lesson). Verified
--      live 2026-12-01: an anonymous PostgREST call (anon key only, no
--      login) to search_catalog_smart returned real catalog rows.
--      The catalog is public CC BY 4.0 data, so no pharmacy data leaked,
--      but the privilege was wrong. Fixed here with explicit per-role
--      revokes, mirroring migration 0016. norm_search_text gets NO
--      grant: it is only used inside SECURITY DEFINER code and generated
--      columns, never called by the app directly.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. RPC: set one pharmacy's subscription end date (platform admin only)
-- ---------------------------------------------------------------------------
create or replace function public.set_subscription_end(
  p_organization_id uuid,
  p_new_end_date date
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_sub public.subscriptions%rowtype;
  v_new_end timestamptz;
  v_old_end timestamptz;
begin
  if v_admin_id is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  if p_new_end_date is null then
    raise exception 'Enter a new end date';
  end if;

  select * into v_sub from public.subscriptions
    where organization_id = p_organization_id for update;
  if not found then
    raise exception 'Subscription not found';
  end if;
  if v_sub.status not in ('trial', 'active') then
    raise exception 'Only a trial or active subscription can be changed';
  end if;

  -- Usable through the whole chosen day (Dhaka time).
  v_new_end := ((p_new_end_date::text || ' 23:59:59')::timestamp at time zone 'Asia/Dhaka');

  if v_sub.status = 'trial' then
    v_old_end := v_sub.trial_ends_at;
    update public.subscriptions set trial_ends_at = v_new_end where id = v_sub.id;
  else
    v_old_end := v_sub.current_period_end;
    update public.subscriptions set current_period_end = v_new_end where id = v_sub.id;
  end if;

  perform public.log_platform_audit(
    'subscription_end_changed', 'subscription', v_sub.id,
    jsonb_build_object(
      'organization_id', p_organization_id,
      'status', v_sub.status,
      'old_end', v_old_end,
      'new_end', v_new_end
    )
  );
  return v_new_end;
end;
$$;

revoke all on function public.set_subscription_end(uuid, date) from public;
revoke all on function public.set_subscription_end(uuid, date) from anon, authenticated, service_role;
grant execute on function public.set_subscription_end(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 2a. Trial length now reads the platform setting (was hardcoded 14 days).
--     The trigger is CREATE OR REPLACE: same signature, so no DROP needed.
-- ---------------------------------------------------------------------------
create or replace function public.create_trial_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trial_days int;
begin
  -- Trial length comes from the platform setting (Settings page),
  -- clamped to the validated range (1–90), falling back to 14 days.
  v_trial_days := greatest(1, least(90, coalesce(
    (select (value)::text::int from public.platform_settings where key = 'trial_days'), 14)));
  insert into public.subscriptions (organization_id, plan, status, trial_ends_at)
  values (new.id, 'starter', 'trial', now() + (v_trial_days || ' days')::interval)
  on conflict (organization_id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2b. Verified-payment period now reads the platform setting (was hardcoded
--     30 days). Same signature and return type, so CREATE OR REPLACE is safe.
-- ---------------------------------------------------------------------------
create or replace function public.verify_subscription_payment(
  p_payment_id uuid,
  p_approve boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_payment public.subscription_payments%rowtype;
  v_period_days int;
begin
  if v_admin_id is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  select * into v_payment from public.subscription_payments
    where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if v_payment.status <> 'pending' then
    raise exception 'Only a pending payment can be verified';
  end if;

  if p_approve then
    -- The paid period comes from the platform setting (Settings page),
    -- clamped to the validated range (1–365), falling back to 30 days.
    v_period_days := greatest(1, least(365, coalesce(
      (select (value)::text::int from public.platform_settings where key = 'subscription_period_days'), 30)));
    update public.subscription_payments
      set status = 'verified', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
    insert into public.subscriptions (
      organization_id, plan, status,
      current_period_start, current_period_end
    ) values (
      v_payment.organization_id, v_payment.plan, 'active',
      now(), now() + (v_period_days || ' days')::interval
    )
    on conflict (organization_id)
    do update set
      plan = excluded.plan,
      status = 'active',
      current_period_start = excluded.current_period_start,
      current_period_end = excluded.current_period_end;
  else
    update public.subscription_payments
      set status = 'rejected', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
  end if;
  return p_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Catalog RPC privileges: explicit per-role revokes (migration 0016
--    pattern). The app calls these with a signed-in user's JWT
--    (authenticated role), so granting to authenticated keeps it working
--    while anonymous callers lose access.
-- ---------------------------------------------------------------------------
revoke all on function public.catalog_stats() from public;
revoke all on function public.catalog_stats() from anon, authenticated, service_role;
grant execute on function public.catalog_stats() to authenticated;

revoke all on function public.search_catalog_smart(text, text, integer) from public;
revoke all on function public.search_catalog_smart(text, text, integer) from anon, authenticated, service_role;
grant execute on function public.search_catalog_smart(text, text, integer) to authenticated;

revoke all on function public.norm_search_text(text) from public;
revoke all on function public.norm_search_text(text) from anon, authenticated, service_role;
-- No grant for norm_search_text: only SECURITY DEFINER code and
-- generated columns use it; the app never calls it directly.
