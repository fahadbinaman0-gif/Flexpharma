-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0007: subscriptions + manual payments
-- (developer panel step 4)
-- ---------------------------------------------------------------------------
-- MODEL:
--   * Every pharmacy gets a 14-day trial automatically when its
--     organization is created (trigger on organizations). No payment
--     needed to try the product.
--   * Plans are the Phase 8 proposal (Starter ৳499, Standard ৳799,
--     Professional ৳1,499, Business ৳2,499+/month) — NOT market-validated
--     prices. The amount on a payment is what the pharmacy actually
--     paid; the admin checks it against the plan when verifying.
--   * Payments are MANUAL: the pharmacy pays by bKash / Nagad / bank
--     and submits the transaction ID here. A platform admin verifies
--     it against the real money received, then the subscription
--     becomes active for 30 days. No payment gateway, no automatic
--     charging, no interest or late fee — ever.
--   * A payment is verified or rejected only by a platform admin, and
--     only while it is pending. A rejected payment changes nothing.
--   * Subscription rows are created by the trigger and updated only
--     through the verify RPC — the app never writes them directly.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations (id) on delete cascade,
  plan text not null default 'starter'
    check (plan in ('starter', 'standard', 'professional', 'business')),
  status text not null default 'trial'
    check (status in ('trial', 'active', 'expired', 'cancelled')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  plan text not null
    check (plan in ('starter', 'standard', 'professional', 'business')),
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('bkash', 'nagad', 'bank', 'other')),
  trx_id text not null,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected')),
  note text,
  submitted_by uuid references auth.users (id) on delete set null,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint subscription_payments_unique_trx
    unique (organization_id, trx_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_subscriptions_organization_id
  on public.subscriptions (organization_id);
create index if not exists idx_subscription_payments_organization_id
  on public.subscription_payments (organization_id);
create index if not exists idx_subscription_payments_status
  on public.subscription_payments (status);

-- ---------------------------------------------------------------------------
-- updated_at trigger (subscriptions only — payments are append-only)
-- ---------------------------------------------------------------------------
drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Trial: a new pharmacy starts on a 14-day trial automatically.
-- Runs inside create_pharmacy (SECURITY DEFINER), so RLS is not a
-- problem. One subscription per organization (UNIQUE).
-- ---------------------------------------------------------------------------
create or replace function public.create_trial_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.subscriptions (organization_id, plan, status, trial_ends_at)
  values (new.id, 'starter', 'trial', now() + interval '14 days')
  on conflict (organization_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_organizations_trial on public.organizations;
create trigger trg_organizations_trial
  after insert on public.organizations
  for each row execute function public.create_trial_subscription();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;
alter table public.subscription_payments enable row level security;

-- subscriptions: readable by active members of the pharmacy. No
-- insert/update/delete policies: rows are created by the trigger and
-- changed only through the admin verify RPC.
drop policy if exists "subscriptions_select_members" on public.subscriptions;
create policy "subscriptions_select_members" on public.subscriptions
  for select to authenticated
  using (public.is_organization_member(organization_id));

-- subscription_payments: readable by active members; the pharmacy
-- Owner submits a payment. No update/delete policies: a payment is
-- verified/rejected only through the admin RPC.
drop policy if exists "subscription_payments_select_members" on public.subscription_payments;
create policy "subscription_payments_select_members" on public.subscription_payments
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "subscription_payments_insert_owner" on public.subscription_payments;
create policy "subscription_payments_insert_owner" on public.subscription_payments
  for insert to authenticated
  with check (public.organization_role(organization_id) = 'owner');

-- ---------------------------------------------------------------------------
-- RPC: the pharmacy Owner submits a manual payment (bKash / Nagad /
-- bank) with its transaction ID. The payment stays pending until a
-- platform admin verifies it. The same transaction ID cannot be
-- submitted twice for the same pharmacy.
-- ---------------------------------------------------------------------------
create or replace function public.submit_subscription_payment(
  p_organization_id uuid,
  p_plan text,
  p_amount numeric,
  p_method text,
  p_trx_id text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_payment_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if public.organization_role(p_organization_id) <> 'owner' then
    raise exception 'forbidden: pharmacy owner only' using errcode = '42501';
  end if;
  if p_plan not in ('starter', 'standard', 'professional', 'business') then
    raise exception 'Invalid plan';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be more than zero';
  end if;
  if p_method not in ('bkash', 'nagad', 'bank', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if p_trx_id is null or btrim(p_trx_id) = '' then
    raise exception 'Enter the transaction ID';
  end if;

  insert into public.subscription_payments (
    organization_id, plan, amount, method, trx_id, note, submitted_by
  ) values (
    p_organization_id, p_plan, p_amount, p_method, btrim(p_trx_id),
    nullif(btrim(coalesce(p_note, '')), ''), v_user_id
  ) returning id into v_payment_id;
  return v_payment_id;
end;
$$;

revoke all on function public.submit_subscription_payment(uuid, text, numeric, text, text, text) from public;
grant execute on function public.submit_subscription_payment(uuid, text, numeric, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: list every pharmacy's subscription (platform admin only).
-- Pharmacies without a subscription row (created before this step)
-- appear with a null plan/status.
-- ---------------------------------------------------------------------------
create or replace function public.list_subscriptions()
returns table (
  organization_id uuid,
  pharmacy_name text,
  owner_email text,
  plan text,
  status text,
  trial_ends_at timestamptz,
  current_period_end timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.name,
    (select u.email from auth.users u
      join public.memberships m on m.user_id = u.id
      where m.organization_id = o.id and m.role = 'owner'
      order by m.created_at asc limit 1),
    s.plan, s.status, s.trial_ends_at, s.current_period_end
  from public.organizations o
  left join public.subscriptions s on s.organization_id = o.id
  where public.is_platform_admin()
  order by o.created_at desc;
$$;

revoke all on function public.list_subscriptions() from public;
grant execute on function public.list_subscriptions() to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: list subscription payments (platform admin only). Optional
-- status filter: 'pending', 'verified', 'rejected', or null for all.
-- ---------------------------------------------------------------------------
create or replace function public.list_subscription_payments(p_status text default null)
returns table (
  payment_id uuid,
  organization_id uuid,
  pharmacy_name text,
  plan text,
  amount numeric,
  method text,
  trx_id text,
  status text,
  submitted_email text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.organization_id, o.name, p.plan, p.amount, p.method,
    p.trx_id, p.status,
    (select u.email from auth.users u where u.id = p.submitted_by),
    p.created_at
  from public.subscription_payments p
  join public.organizations o on o.id = p.organization_id
  where public.is_platform_admin()
    and (p_status is null or p.status = p_status)
  order by p.created_at desc;
$$;

revoke all on function public.list_subscription_payments(text) from public;
grant execute on function public.list_subscription_payments(text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: verify or reject a pending payment (platform admin only).
-- Approving activates the subscription for 30 days from now, on the
-- plan the pharmacy paid for. Rejecting changes nothing else.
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
      now(), now() + interval '30 days'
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
grant execute on function public.verify_subscription_payment(uuid, boolean) to authenticated;
