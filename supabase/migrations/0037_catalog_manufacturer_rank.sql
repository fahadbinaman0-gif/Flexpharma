-- Migration 0037: rank catalog search with big manufacturers first (2026-12-03).
--
-- A generic search ("paracetamol") matches 376 brands, all in the same
-- relevance tier (generic contains the query), so the old order was
-- alphabetical — an obscure brand could sit above Napa, the brand
-- customers actually ask for. The relevance tiers themselves are
-- unchanged (exact / starts-with / whole word / contains / generic /
-- other, migration 0029); within a tier, brands from manufacturers
-- with more brands in the catalog now come first, then brand_name.
-- Manufacturer size is the popularity proxy the catalog carries:
-- the big companies' brands (Napa/Beximco, Ace/Square) are the ones
-- the counter reaches for first. The counts are computed once per
-- query in a CTE, not per row.
--
-- Same function signature and return type as migration 0029, so
-- CREATE OR REPLACE is safe (no 42P13) and keeps the existing grants.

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

  v_sql := 'with manufacturer_counts as ('
    || 'select manufacturer, count(*) as brand_count '
    || 'from public.medicine_catalog group by manufacturer'
    || ') select m.* from public.medicine_catalog m'
    || ' left join manufacturer_counts mc on mc.manufacturer = m.manufacturer'
    || ' where 1 = 1'
    || v_clause
    || case when p_system is not null
      then format(' and m.system = %L', p_system)
      else '' end
    || ' order by case'
    || ' when m.brand_norm = ' || quote_literal(v_norm_term) || ' then 0'
    || ' when m.brand_norm like ' || quote_literal(v_norm_term || '%') || ' then 1'
    || ' when lower(m.brand_name) like ' || quote_literal('% ' || v_escaped_term || '%') || ' escape ' || quote_literal('\') || ' then 2'
    || ' when m.brand_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 3'
    || ' when m.generic_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 4'
    || ' else 5 end, mc.brand_count desc nulls last, m.brand_name asc limit '
    || greatest(1, least(coalesce(p_limit, 25), 100))::text;

  return query execute v_sql;
end;
$$;

-- Callable RPCs are revoked from public and granted to authenticated
-- (the project's privilege pattern — Supabase grants EXECUTE to
-- anon/authenticated/service_role on new functions by default).
revoke all on function public.search_catalog_smart(text, text, integer) from public;
grant execute on function public.search_catalog_smart(text, text, integer) to authenticated;
