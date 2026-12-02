-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0026: catalog stats (catalog display polish)
-- ---------------------------------------------------------------------------
-- One read-only count per medicine system, so the catalog page can
-- show how the 51,695 DGDA-registered medicines split across
-- Allopathic / Ayurvedic / Herbal / Homeopathic / Unani. Reference
-- data only — no write, no interest, nothing financial here.
-- ---------------------------------------------------------------------------

create or replace function public.catalog_stats()
returns table (
  system text,
  medicine_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select m.system::text, count(*)
  from public.medicine_catalog m
  group by m.system
  order by m.system;
$$;

revoke all on function public.catalog_stats() from public;
grant execute on function public.catalog_stats() to authenticated;
