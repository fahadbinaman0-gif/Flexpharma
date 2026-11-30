-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0010: developer panel step 5 — audit log +
-- platform settings
-- ---------------------------------------------------------------------------
-- Audit log:
--   * platform_audit_log — one row per platform-admin action. The
--     first writer is verify_subscription_payment() (approve / reject);
--     future admin RPCs reuse log_platform_audit(). Rows are
--     append-only: no update or delete policy, and no direct insert
--     policy — writes go through the SECURITY DEFINER helper only.
--     Actor email is cast to text when read (auth.users.email is
--     varchar(255) — the 42804 lesson from migration 0008).
--
-- Platform settings:
--   * platform_settings — key/value rows for the two numbers the
--     platform actually runs on today: trial_days (new pharmacies
--     start on a trial of this many days) and
--     subscription_period_days (how long a verified payment keeps a
--     subscription active). Seeded with today's values (14 and 30).
--     The trial trigger and verify_subscription_payment() read them
--     instead of hardcoded numbers; changing a setting is itself
--     written to the audit log.
--   * update_platform_setting() accepts ONLY those two keys, with
--     ranges (trial 1–90 days, period 1–365 days). Plan prices stay
--     a Phase 8 decision and are not editable here.
--
-- What is deliberately NOT here: pharmacy-level audit (sales,
-- purchases, stock changes) — that is the master-prompt audit-log
-- module and arrives with the pharmacy reporting work; this step is
-- the platform (admin) audit only.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.platform_settings (key, value) values
  ('trial_days', '14'::jsonb),
  ('subscription_period_days', '30'::jsonb)
on conflict (key) do nothing;

create table if not exists public.platform_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_audit_log_created
  on public.platform_audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security: admin-only reads; writes only through the
-- SECURITY DEFINER functions below.
-- ---------------------------------------------------------------------------
alter table public.platform_settings enable row level security;
alter table public.platform_audit_log enable row level security;

drop policy if exists "platform_settings_select_admin" on public.platform_settings;
create policy "platform_settings_select_admin" on public.platform_settings
  for select using (public.is_platform_admin());

drop policy if exists "platform_audit_log_select_admin" on public.platform_audit_log;
create policy "platform_audit_log_select_admin" on public.platform_audit_log
  for select using (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- Helper: write one audit row (admin-only). Called by admin RPCs.
-- ---------------------------------------------------------------------------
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
  if v_admin_id is null then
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

-- ---------------------------------------------------------------------------
-- RPC: list audit rows, newest first (admin-only).
-- ---------------------------------------------------------------------------
create or replace function public.list_platform_audit_log(p_limit integer default 100)
returns table (
  id uuid,
  actor_email text,
  action text,
  target_type text,
  target_id uuid,
  details jsonb,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, u.email::text, a.action, a.target_type, a.target_id,
    a.details, a.created_at
  from public.platform_audit_log a
  left join auth.users u on u.id = a.actor_id
  where public.is_platform_admin()
  order by a.created_at desc
  limit least(coalesce(p_limit, 100), 200);
$$;

revoke all on function public.list_platform_audit_log(integer) from public;
grant execute on function public.list_platform_audit_log(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: list platform settings (admin-only).
-- ---------------------------------------------------------------------------
create or replace function public.list_platform_settings()
returns table (
  key text,
  value jsonb,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select s.key, s.value, s.updated_at
  from public.platform_settings s
  where public.is_platform_admin()
  order by s.key asc;
$$;

revoke all on function public.list_platform_settings() from public;
grant execute on function public.list_platform_settings() to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: update one platform setting (admin-only). Only the two known
-- keys, with ranges. The change itself is written to the audit log.
-- ---------------------------------------------------------------------------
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
  if p_key = 'trial_days' then
    v_int := (p_value::text)::integer;
    if v_int < 1 or v_int > 90 then
      raise exception 'Trial days must be between 1 and 90';
    end if;
  elsif p_key = 'subscription_period_days' then
    v_int := (p_value::text)::integer;
    if v_int < 1 or v_int > 365 then
      raise exception 'Subscription period must be between 1 and 365 days';
    end if;
  else
    raise exception 'Unknown platform setting';
  end if;
  update public.platform_settings
  set value = p_value, updated_at = now(), updated_by = v_admin_id
  where key = p_key;
  if not found then
    raise exception 'Unknown platform setting';
  end if;
  perform public.log_platform_audit(
    'platform_setting.updated', 'platform_setting', null,
    jsonb_build_object('key', p_key, 'value', p_value)
  );
  return p_key;
end;
$$;

revoke all on function public.update_platform_setting(text, jsonb) from public;
grant execute on function public.update_platform_setting(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Trial trigger now reads trial_days from platform_settings (was a
-- hardcoded 14 days). Falls back to 14 when the row is missing.
-- ---------------------------------------------------------------------------
create or replace function public.create_trial_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trial_days integer := coalesce(
    (select (value::text)::integer from public.platform_settings where key = 'trial_days'),
    14
  );
begin
  insert into public.subscriptions (organization_id, plan, status, trial_ends_at)
  values (new.id, 'starter', 'trial', now() + make_interval(days => v_trial_days))
  on conflict (organization_id) do nothing;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- verify_subscription_payment(): the paid period now reads
-- subscription_period_days (was hardcoded 30 days), and every verify /
-- reject is written to the audit log.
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
  v_period_days integer := coalesce(
    (select (value::text)::integer from public.platform_settings where key = 'subscription_period_days'),
    30
  );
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
    update public.subscription_payments
      set status = 'verified', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
    insert into public.subscriptions (
      organization_id, plan, status,
      current_period_start, current_period_end
    ) values (
      v_payment.organization_id, v_payment.plan, 'active',
      now(), now() + make_interval(days => v_period_days)
    )
    on conflict (organization_id)
    do update set
      plan = excluded.plan,
      status = 'active',
      current_period_start = excluded.current_period_start,
      current_period_end = excluded.current_period_end;
    perform public.log_platform_audit(
      'subscription_payment.verified', 'subscription_payment', p_payment_id,
      jsonb_build_object(
        'organization_id', v_payment.organization_id,
        'plan', v_payment.plan,
        'amount', v_payment.amount,
        'method', v_payment.method,
        'trx_id', v_payment.trx_id
      )
    );
  else
    update public.subscription_payments
      set status = 'rejected', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
    perform public.log_platform_audit(
      'subscription_payment.rejected', 'subscription_payment', p_payment_id,
      jsonb_build_object(
        'organization_id', v_payment.organization_id,
        'plan', v_payment.plan,
        'amount', v_payment.amount,
        'method', v_payment.method,
        'trx_id', v_payment.trx_id
      )
    );
  end if;
  return p_payment_id;
end;
$$;

revoke all on function public.verify_subscription_payment(uuid, boolean) from public;
grant execute on function public.verify_subscription_payment(uuid, boolean) to authenticated;
