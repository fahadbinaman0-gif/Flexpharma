-- Migration 0038: rank generic searches with real brands from big manufacturers first (2026-12-03).
--
-- Migration 0037 ordered within a relevance tier by manufacturer
-- size, but for a generic query ("paracetamol") the brand-matching
-- tiers (0-3: products literally called "Paracetamol") still buried
-- the real brands (tier 4: Napa, Ace). Verified live after 0037:
-- the top 10 were all brand "Paracetamol" from small makers.
--
-- Now the search first asks whether the typed query IS a generic
-- (some row's generic_norm equals it). When it is, the order is:
--   1. manufacturers with more brands in the catalog first
--      (the big companies' products are the ones customers ask for),
--   2. real brands before products whose brand just starts with the
--      generic name ("Paracetamol", "Paracetamol 500"),
--   3. the relevance tiers, then brand_name.
-- So "paracetamol" opens with Renova / Ace / Napa, not with a
-- "Paracetamol" commodity row. A brand query ("napa") is not a
-- generic, so it keeps the plain tier order (exact / starts-with /
-- whole word / contains / generic). The generic check is one indexed
-- lookup (the btree below); the counts still come from the CTE.
--
-- Same function signature as 0029/0037, so CREATE OR REPLACE is safe.

create index if not exists idx_medicine_catalog_generic_norm_btree
  on public.medicine_catalog (generic_norm);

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
  v_is_generic boolean;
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

  -- True when the typed query is itself a generic name in the
  -- catalog ("paracetamol") rather than a brand ("napa").
  select exists (
    select 1 from public.medicine_catalog
    where generic_norm = v_norm_term
  ) into v_is_generic;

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
    || ' order by'
    || ' case when ' || case when v_is_generic then 'true' else 'false' end
    || ' then mc.brand_count else 0 end desc nulls last,'
    || ' case when ' || case when v_is_generic then 'true' else 'false' end
    || ' and m.brand_norm like ' || quote_literal(v_norm_term || '%')
    || ' then 1 else 0 end,'
    || ' case'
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
