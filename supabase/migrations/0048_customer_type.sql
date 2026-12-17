-- ---------------------------------------------------------------------------
-- Flexpharma — migration 0048: customer type (owner request 2026-12-16)
-- ---------------------------------------------------------------------------
-- Saved customers get a type so the counter can tell at a glance who
-- usually buys on credit:
--   'regular' — pays in full (the default for everyone)
--   'credit'  — a due (baki) customer; may take medicine now and
--               pay later, tracked on the Outstanding dues page
-- Walk-in is NOT a stored type: it simply means no customer was
-- picked in POS, and walk-ins still pay in full.
--
-- Purely additive and safe to apply before the code ships: existing
-- rows default to 'regular', then anyone who already owes money is
-- backfilled to 'credit' using the canonical sale_due() from
-- migration 0025. No business rule changes — a partial payment
-- still needs a picked customer of either type.
-- ---------------------------------------------------------------------------

alter table public.customers
  add column if not exists customer_type text not null default 'regular';

alter table public.customers
  drop constraint if exists customers_customer_type_check;
alter table public.customers
  add constraint customers_customer_type_check
  check (customer_type in ('regular', 'credit'));

-- Backfill: a customer with any outstanding due is a credit customer.
update public.customers c
set customer_type = 'credit'
where c.customer_type = 'regular'
  and exists (
    select 1
    from public.sales s
    where s.customer_id = c.id
      and s.status = 'completed'
      and public.sale_due(s.id) > 0
  );
