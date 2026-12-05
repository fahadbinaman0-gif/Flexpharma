-- Migration 0035: Medicine Directory browse RPCs (2026-12-03).
--
-- The catalog page already searches the 51,695-row DGDA catalog, but
-- it cannot browse it: PostgREST has no GROUP BY, so the distinct
-- brand / generic / company / dosage-form lists MedEx shows (with
-- their counts, A–Z letters and filters) need database functions.
-- These RPCs are the directory's read layer — all read-only, all
-- SECURITY DEFINER over the global catalog table, all revoked from
-- public and granted to authenticated only (the project's privilege
-- pattern — Supabase grants EXECUTE to anon/authenticated/
-- service_role on new functions by default).
--
-- What each one returns:
--   directory_counts          one row: distinct brands, generics,
--                             manufacturers, dosage forms.
--   directory_brands          one row per brand: its generic, system
--                             and how many variants (strengths/forms)
--                             it has; letter / text / system /
--                             manufacturer / form filters, paged.
--   directory_generics        one row per generic: how many brands
--                             carry it; letter / text filters, paged.
--   directory_companies       one row per manufacturer: how many
--                             brands and generics it makes; letter /
--                             text filters, paged.
--   directory_forms           one row per dosage form: how many
--                             medicines come in it, most common first.
--   directory_company_stats   one row for one manufacturer: its
--                             brand, generic and medicine totals.
--   directory_generic_brands  the catalog rows of one generic, with
--                             company / strength filters and name or
--                             price sorting, paged.
--   directory_generic_filters the company and strength options for
--                             one generic's filter dropdowns.
--   directory_brand_variants every catalog row of one brand — the
--                             "also available as" list on a brand page.
--
-- Text filters reuse the token rule from search_catalog_smart
-- (migration 0028/0029): every word must appear in the searched
-- normalized column, so "napa" never matches "Anapain" in a brand
-- list. Letter filters match the first character; "#" means "starts
-- with something other than A–Z" (brands that start with a digit).
-- total_count rides on every paged row (count(*) over ()) so the
-- page knows how many pages there are without a second query.
-- ---------------------------------------------------------------------------

create or replace function public.directory_counts()
returns table (
  brands bigint,
  generics bigint,
  manufacturers bigint,
  forms bigint
)
language sql
security definer
set search_path = public
as $$
  select
    count(distinct brand_name),
    count(distinct generic_name),
    count(distinct manufacturer),
    count(distinct dosage_form)
  from public.medicine_catalog;
$$;

create or replace function public.directory_brands(
  p_letter text default null,
  p_q text default null,
  p_system text default null,
  p_manufacturer text default null,
  p_form text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  brand_name text,
  generic_name text,
  system text,
  variants bigint,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tokens text[];
  v_token text;
  v_clause text := '';
  v_sql text;
begin
  select array_agg(t) into v_tokens
  from unnest(
    regexp_split_to_array(lower(trim(coalesce(p_q, ''))), '[^a-z0-9]+')
  ) as t
  where t <> '';
  if v_tokens is not null then
    foreach v_token in array v_tokens loop
      v_clause := v_clause || format(
        ' and brand_norm like %L', '%' || v_token || '%'
      );
    end loop;
  end if;

  v_sql := 'select brand_name, min(generic_name) as generic_name,'
    || ' min(system) as system, count(*) as variants,'
    || ' count(*) over () as total_count'
    || ' from public.medicine_catalog where 1 = 1'
    || v_clause
    || case when p_letter is not null and p_letter <> '' and p_letter <> '#'
      then format(' and upper(left(brand_name, 1)) = %L', upper(p_letter))
      when p_letter = '#'
      then ' and left(brand_name, 1) !~* ''^[a-z]'''
      else '' end
    || case when p_system is not null and p_system <> ''
      then format(' and system = %L', p_system)
      else '' end
    || case when p_manufacturer is not null and p_manufacturer <> ''
      then format(' and manufacturer = %L', p_manufacturer)
      else '' end
    || case when p_form is not null and p_form <> ''
      then format(' and dosage_form = %L', p_form)
      else '' end
    || ' group by brand_name order by brand_name asc'
    || ' limit ' || greatest(1, least(coalesce(p_limit, 25), 100))::text
    || ' offset ' || greatest(0, coalesce(p_offset, 0))::text;

  return query execute v_sql;
end;
$$;

create or replace function public.directory_generics(
  p_letter text default null,
  p_q text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  generic_name text,
  brands bigint,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tokens text[];
  v_token text;
  v_clause text := '';
  v_sql text;
begin
  select array_agg(t) into v_tokens
  from unnest(
    regexp_split_to_array(lower(trim(coalesce(p_q, ''))), '[^a-z0-9]+')
  ) as t
  where t <> '';
  if v_tokens is not null then
    foreach v_token in array v_tokens loop
      v_clause := v_clause || format(
        ' and generic_norm like %L', '%' || v_token || '%'
      );
    end loop;
  end if;

  v_sql := 'select generic_name, count(distinct brand_name) as brands,'
    || ' count(*) over () as total_count'
    || ' from public.medicine_catalog'
    || ' where generic_name is not null'
    || v_clause
    || case when p_letter is not null and p_letter <> '' and p_letter <> '#'
      then format(' and upper(left(generic_name, 1)) = %L', upper(p_letter))
      when p_letter = '#'
      then ' and left(generic_name, 1) !~* ''^[a-z]'''
      else '' end
    || ' group by generic_name order by generic_name asc'
    || ' limit ' || greatest(1, least(coalesce(p_limit, 25), 100))::text
    || ' offset ' || greatest(0, coalesce(p_offset, 0))::text;

  return query execute v_sql;
end;
$$;

create or replace function public.directory_companies(
  p_letter text default null,
  p_q text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  manufacturer text,
  brands bigint,
  generics bigint,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tokens text[];
  v_token text;
  v_clause text := '';
  v_sql text;
begin
  select array_agg(t) into v_tokens
  from unnest(
    regexp_split_to_array(lower(trim(coalesce(p_q, ''))), '[^a-z0-9]+')
  ) as t
  where t <> '';
  if v_tokens is not null then
    foreach v_token in array v_tokens loop
      v_clause := v_clause || format(
        ' and manufacturer_norm like %L', '%' || v_token || '%'
      );
    end loop;
  end if;

  v_sql := 'select manufacturer, count(distinct brand_name) as brands,'
    || ' count(distinct generic_name) as generics,'
    || ' count(*) over () as total_count'
    || ' from public.medicine_catalog'
    || ' where manufacturer is not null'
    || v_clause
    || case when p_letter is not null and p_letter <> '' and p_letter <> '#'
      then format(' and upper(left(manufacturer, 1)) = %L', upper(p_letter))
      when p_letter = '#'
      then ' and left(manufacturer, 1) !~* ''^[a-z]'''
      else '' end
    || ' group by manufacturer order by manufacturer asc'
    || ' limit ' || greatest(1, least(coalesce(p_limit, 25), 100))::text
    || ' offset ' || greatest(0, coalesce(p_offset, 0))::text;

  return query execute v_sql;
end;
$$;

create or replace function public.directory_forms()
returns table (
  dosage_form text,
  medicines bigint
)
language sql
security definer
set search_path = public
as $$
  select dosage_form, count(*) as medicines
  from public.medicine_catalog
  where dosage_form is not null
  group by dosage_form
  order by medicines desc, dosage_form asc;
$$;

create or replace function public.directory_company_stats(
  p_manufacturer text
)
returns table (
  brands bigint,
  generics bigint,
  medicines bigint
)
language sql
security definer
set search_path = public
as $$
  select
    count(distinct brand_name),
    count(distinct generic_name),
    count(*)
  from public.medicine_catalog
  where manufacturer = p_manufacturer;
$$;

create or replace function public.directory_generic_brands(
  p_generic text,
  p_company text default null,
  p_strength text default null,
  p_sort text default 'name',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  system text,
  brand_name text,
  generic_name text,
  strength text,
  dosage_form text,
  manufacturer text,
  retail_price numeric,
  use_for text,
  source_ref text,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := 'select id, system, brand_name, generic_name, strength,'
    || ' dosage_form, manufacturer, retail_price, use_for, source_ref,'
    || ' created_at, count(*) over () as total_count'
    || ' from public.medicine_catalog'
    || format(' where generic_name = %L', p_generic)
    || case when p_company is not null and p_company <> ''
      then format(' and manufacturer = %L', p_company)
      else '' end
    || case when p_strength is not null and p_strength <> ''
      then format(' and strength = %L', p_strength)
      else '' end
    || case when p_sort = 'price'
      then ' order by retail_price asc nulls last, brand_name asc'
      else ' order by brand_name asc, strength asc nulls last' end
    || ' limit ' || greatest(1, least(coalesce(p_limit, 25), 100))::text
    || ' offset ' || greatest(0, coalesce(p_offset, 0))::text;

  return query execute v_sql;
end;
$$;

create or replace function public.directory_generic_filters(
  p_generic text
)
returns table (
  manufacturers text[],
  strengths text[]
)
language sql
security definer
set search_path = public
as $$
  select
    array_agg(distinct manufacturer order by manufacturer)
      filter (where manufacturer is not null),
    array_agg(distinct strength order by strength)
      filter (where strength is not null)
  from public.medicine_catalog
  where generic_name = p_generic;
$$;

create or replace function public.directory_brand_variants(
  p_brand text
)
returns setof public.medicine_catalog
language sql
security definer
set search_path = public
as $$
  select *
  from public.medicine_catalog
  where brand_name = p_brand
  order by strength asc nulls last, dosage_form asc nulls last
  limit 50;
$$;

-- Callable RPCs are revoked from public and granted to authenticated
-- (the project's privilege pattern — Supabase grants EXECUTE to
-- anon/authenticated/service_role on new functions by default).
revoke all on function public.directory_counts() from public;
grant execute on function public.directory_counts() to authenticated;

revoke all on function public.directory_brands(text, text, text, text, text, integer, integer) from public;
grant execute on function public.directory_brands(text, text, text, text, text, integer, integer) to authenticated;

revoke all on function public.directory_generics(text, text, integer, integer) from public;
grant execute on function public.directory_generics(text, text, integer, integer) to authenticated;

revoke all on function public.directory_companies(text, text, integer, integer) from public;
grant execute on function public.directory_companies(text, text, integer, integer) to authenticated;

revoke all on function public.directory_forms() from public;
grant execute on function public.directory_forms() to authenticated;

revoke all on function public.directory_company_stats(text) from public;
grant execute on function public.directory_company_stats(text) to authenticated;

revoke all on function public.directory_generic_brands(text, text, text, text, integer, integer) from public;
grant execute on function public.directory_generic_brands(text, text, text, text, integer, integer) to authenticated;

revoke all on function public.directory_generic_filters(text) from public;
grant execute on function public.directory_generic_filters(text) to authenticated;

revoke all on function public.directory_brand_variants(text) from public;
grant execute on function public.directory_brand_variants(text) to authenticated;
