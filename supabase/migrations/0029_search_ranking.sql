-- Migration 0029: rank catalog search by relevance + make it fast (2026-12-01).
--
-- Two complaints about the catalog search, fixed together:
--
-- 1. RANKING — typing "napa" returned Anapain / Bonapart / Sona-pata
--    rows BEFORE Napa, because the search only matched substrings and
--    sorted by brand_name alphabetically — and "napa" sits inside
--    "Anapain", "Bonapart" and "Sona pata". New order, best match first:
--      0 brand is exactly the query        ("Napa" for "napa")
--      1 brand starts with the query       ("Napa 500", "Napa EXTRA")
--      2 the query is a whole word in the brand ("X Napa 500")
--      3 brand contains the query          ("Anapain", "Bonapart")
--      4 generic contains the query        ("Sona pata" for "napa")
--      5 anything else that matched        (strength / dosage / manufacturer)
--    Same tiers as medicineSearchRank in src/lib/search.ts (the
--    Medicines page uses the same ranking in the browser).
--
-- 2. SPEED — "Searching…" stayed up too long. Every keystroke ran a
--    sequential scan over all 51,695 rows computing regexp_replace on
--    5 columns per row (~260k regexp calls for a one-word query).
--    Now the normalized text is stored once per row (generated
--    columns) and searched through trigram indexes, so a query is a
--    fast index lookup instead of a full-table regexp sweep.
--    The search box also waits 150 ms after the last keystroke
--    instead of 300 ms.
--
-- Same function signature and return type as migration 0028, so
-- CREATE OR REPLACE is safe (no 42P13).

-- Trigram indexes for fast LIKE '%word%' matching.
create extension if not exists pg_trgm;

-- Normalized text, computed once when a row is written, not on every
-- search. norm_search_text is immutable, so it may feed generated
-- columns. Existing rows get their values filled in by this ALTER.
alter table public.medicine_catalog
  add column if not exists brand_norm text
    generated always as (norm_search_text(brand_name)) stored,
  add column if not exists generic_norm text
    generated always as (norm_search_text(generic_name)) stored,
  add column if not exists strength_norm text
    generated always as (norm_search_text(strength)) stored,
  add column if not exists dosage_norm text
    generated always as (norm_search_text(dosage_form)) stored,
  add column if not exists manufacturer_norm text
    generated always as (norm_search_text(manufacturer)) stored;

create index if not exists idx_medicine_catalog_brand_norm_trgm
  on public.medicine_catalog using gin (brand_norm gin_trgm_ops);
create index if not exists idx_medicine_catalog_generic_norm_trgm
  on public.medicine_catalog using gin (generic_norm gin_trgm_ops);
create index if not exists idx_medicine_catalog_strength_norm_trgm
  on public.medicine_catalog using gin (strength_norm gin_trgm_ops);
create index if not exists idx_medicine_catalog_dosage_norm_trgm
  on public.medicine_catalog using gin (dosage_norm gin_trgm_ops);
create index if not exists idx_medicine_catalog_manufacturer_norm_trgm
  on public.medicine_catalog using gin (manufacturer_norm gin_trgm_ops);

create or replace function public.search_catalog_smart(
  p_term text,
  p_system text default null,
  p_limit integer default 25
)
returns setof public.medicine_catalog
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tokens text[];
  v_token text;
  v_clause text := '';
  v_sql text;
  v_norm_term text;
  v_escaped_term text;
begin
  -- Words of the query, split on anything that is not a letter/digit.
  select array_agg(t) into v_tokens
  from unnest(
    regexp_split_to_array(lower(trim(coalesce(p_term, ''))), '[^a-z0-9]+')
  ) as t
  where t <> '';
  if v_tokens is null then
    return;
  end if;

  -- Every word must match at least one stored normalized column
  -- (AND across words, OR across fields). Tokens come from the split
  -- above, so they hold only [a-z0-9] and cannot smuggle LIKE
  -- wildcards in. The trigram indexes serve these LIKEs.
  foreach v_token in array v_tokens loop
    v_clause := v_clause || format(
      ' and (brand_norm like %1$L'
      ' or generic_norm like %1$L'
      ' or strength_norm like %1$L'
      ' or dosage_norm like %1$L'
      ' or manufacturer_norm like %1$L)',
      '%' || v_token || '%'
    );
  end loop;

  -- The whole typed query, normalized (letters/digits only) for the
  -- exact/prefix/contains tiers. The word-boundary tier uses the raw
  -- query with LIKE wildcards escaped, so a typed % or _ cannot act
  -- as a wildcard.
  v_norm_term := norm_search_text(p_term);
  v_escaped_term := replace(
    replace(
      replace(lower(trim(coalesce(p_term, ''))), '\', '\\'),
      '%', '\%'),
    '_', '\_');

  v_sql := 'select * from public.medicine_catalog where 1 = 1'
    || v_clause
    || case when p_system is not null
      then format(' and system = %L', p_system)
      else '' end
    || ' order by case'
    || ' when brand_norm = ' || quote_literal(v_norm_term) || ' then 0'
    || ' when brand_norm like ' || quote_literal(v_norm_term || '%') || ' then 1'
    || ' when lower(brand_name) like ' || quote_literal('% ' || v_escaped_term || '%') || ' escape ' || quote_literal('\') || ' then 2'
    || ' when brand_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 3'
    || ' when generic_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 4'
    || ' else 5 end, brand_name asc limit '
    || greatest(1, least(coalesce(p_limit, 25), 100))::text;

  return query execute v_sql;
end;
$$;

-- Callable RPCs are revoked from public and granted to authenticated
-- (the project's privilege pattern — Supabase grants EXECUTE to
-- anon/authenticated/service_role on new functions by default).
revoke all on function public.search_catalog_smart(text, text, integer) from public;
grant execute on function public.search_catalog_smart(text, text, integer) to authenticated;
