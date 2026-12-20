-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0050: Developer Panel username/password login
-- (owner, 2026-12-19, cPanel-style)
-- ---------------------------------------------------------------------------
--   * Credentials live in ONE platform_settings row 'developer_login'
--     = {"username": "...", "salt": "...", "hash": "..."} — scrypt
--     hash + salt computed in the app server. Plaintext is never
--     stored or returned.
--   * get_developer_login() is service_role ONLY (the app server
--     verifies the password). anon/authenticated cannot read the row:
--     platform_settings RLS is admin-only select, and
--     list_platform_settings() now EXCLUDES the developer_login row
--     so even a platform admin's browser never receives the hash.
--   * set_developer_login() requires a real platform-admin Supabase
--     session (row in platform_admins) — the developer password alone
--     can never change itself. Recovery stays: sign in with the
--     owner Google/email account, open Admin Settings, set a new one.
--   * is_platform_admin() also returns true for service_role, so the
--     app server (after verifying the developer password and issuing
--     its signed session cookie) can call the existing admin RPCs.
--     Browser roles are unchanged: anon/authenticated still need a
--     platform_admins row. The service-role key never leaves the
--     server.
--   * Admin write RPCs accept service_role with a null actor; audit
--     rows then carry actor_id null (details say via developer login
--     where the app adds it).
-- ---------------------------------------------------------------------------

-- 1. is_platform_admin: service_role (app server) counts as admin.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.role() = 'service_role' or exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid()
  );
$$;

-- 2. list_platform_settings: never return the credential row.
create or replace function public.list_platform_settings()
returns table (key text, value jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select s.key, s.value, s.updated_at
  from public.platform_settings s
  where public.is_platform_admin()
    and s.key <> 'developer_login'
  order by s.key asc;
$$;

revoke all on function public.list_platform_settings() from public;
grant execute on function public.list_platform_settings() to authenticated;

-- 3. Audit helper: service_role may write with a null actor.
create or replace function public.log_platform_audit(
  p_action text,
  p_target_type text default null,
  p_target_id uuid default null,
  p_details jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_id uuid;
begin
  if v_admin_id is null and auth.role() <> 'service_role' then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  insert into public.platform_audit_log (actor_id, action, target_type, target_id, details)
  values (v_admin_id, p_action, p_target_type, p_target_id, p_details)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.log_platform_audit(text, text, uuid, jsonb) from public;
grant execute on function public.log_platform_audit(text, text, uuid, jsonb) to authenticated;

-- 4. update_platform_setting: same as 0049, service_role actor allowed.
create or replace function public.update_platform_setting(p_key text, p_value jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_int integer;
begin
  if v_admin_id is null and auth.role() <> 'service_role' then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  v_int := (p_value::text)::integer;
  if p_key = 'trial_days' then
    if v_int < 1 or v_int > 90 then raise exception 'Trial days must be between 1 and 90'; end if;
  elsif p_key = 'subscription_period_days' then
    if v_int < 1 or v_int > 365 then raise exception 'Subscription period must be between 1 and 365 days'; end if;
  elsif p_key in ('plan_price_starter','plan_price_standard','plan_price_professional','plan_price_business') then
    if v_int < 1 or v_int > 100000 then raise exception 'Plan price must be between 1 and 100000 taka'; end if;
  else
    raise exception 'Unknown platform setting';
  end if;
  insert into public.platform_settings (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), v_admin_id)
  on conflict (key) do update
    set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  perform public.log_platform_audit(
    'platform_setting.updated', 'platform_setting', null,
    jsonb_build_object('key', p_key, 'value', p_value)
  );
  return p_key;
end;
$$;

revoke all on function public.update_platform_setting(text, jsonb) from public;
grant execute on function public.update_platform_setting(text, jsonb) to authenticated;

-- 5. set_subscription_end: same as 0030, service_role actor allowed.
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
  if v_admin_id is null and auth.role() <> 'service_role' then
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
grant execute on function public.set_subscription_end(uuid, date) to service_role;

-- 6. verify_subscription_payment: same as 0030, service_role allowed.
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
  if v_admin_id is null and auth.role() <> 'service_role' then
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
    v_period_days := greatest(1, least(365, coalesce(
      (select (value)::text::int from public.platform_settings where key = 'subscription_period_days'), 30)));
    update public.subscription_payments
      set status = 'verified', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
    insert into public.subscriptions (
      organization_id, plan, status, current_period_start, current_period_end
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

revoke all on function public.verify_subscription_payment(uuid, boolean) from public;
revoke all on function public.verify_subscription_payment(uuid, boolean) from anon, authenticated, service_role;
grant execute on function public.verify_subscription_payment(uuid, boolean) to authenticated;
grant execute on function public.verify_subscription_payment(uuid, boolean) to service_role;

-- 7. Developer credential read: service_role ONLY.
create or replace function public.get_developer_login()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select s.value from public.platform_settings s where s.key = 'developer_login';
$$;

revoke all on function public.get_developer_login() from public;
revoke all on function public.get_developer_login() from anon, authenticated;
grant execute on function public.get_developer_login() to service_role;

-- 8. Developer credential write: real platform-admin session ONLY
--    (not service_role, not the developer password itself).
create or replace function public.set_developer_login(p_value jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
begin
  if v_admin_id is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (select 1 from public.platform_admins a where a.user_id = v_admin_id) then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  if coalesce(p_value->>'username', '') = ''
     or coalesce(p_value->>'salt', '') = ''
     or coalesce(p_value->>'hash', '') = '' then
    raise exception 'Invalid developer login';
  end if;
  insert into public.platform_settings (key, value, updated_at, updated_by)
  values ('developer_login', p_value, now(), v_admin_id)
  on conflict (key) do update
    set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  insert into public.platform_audit_log (actor_id, action, target_type, details)
  values (v_admin_id, 'developer_login.updated', 'platform_setting',
          jsonb_build_object('username', p_value->>'username'));
  return 'developer_login';
end;
$$;

revoke all on function public.set_developer_login(jsonb) from public;
revoke all on function public.set_developer_login(jsonb) from anon, service_role;
grant execute on function public.set_developer_login(jsonb) to authenticated;

-- 9. Login audit events: service_role ONLY (app server after verify).
create or replace function public.log_developer_login_event(p_action text, p_username text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action not in ('developer_login.success', 'developer_login.failed') then
    raise exception 'Unknown event';
  end if;
  insert into public.platform_audit_log (actor_id, action, target_type, details)
  values (null, p_action, 'platform_setting',
          jsonb_build_object('username', p_username, 'via', 'developer_login'))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.log_developer_login_event(text, text) from public;
revoke all on function public.log_developer_login_event(text, text) from anon, authenticated;
grant execute on function public.log_developer_login_event(text, text) to service_role;
