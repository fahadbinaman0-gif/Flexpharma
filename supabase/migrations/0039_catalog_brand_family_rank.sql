-- Migration 0039: rank generic searches one row per brand family (2026-12-03).
--
-- Migration 0038 ordered a generic query by the maker's TOTAL
-- catalog size, but one maker's many strengths still filled the
-- page: verified live, "paracetamol" opened with Reset/Resadol
-- (Incepta), Napa sat at position 64 and Ace at 25 — the user
-- would never reach Napa. Simulated against the catalog data before
-- writing this: with 0038's order Napa is 64th, Ace 25th.
--
-- Now the search counts each maker's share of THIS query's matches
-- (makers with more of this generic first), and a generic query
-- keeps one row per brand family (first word of the brand name),
-- so one maker's many strengths do not fill the page. The kept row
-- is the plain brand name first, then the tablet form. Simulated
-- top 5 for "paracetamol": Fast, Napa, Ace, Renova, Reset — Napa
-- and Ace inside the first 8 the POS shows. A brand query ("napa")
-- is not a generic, so it keeps the plain tier order with all
-- strengths shown (Napa first, verified live under 0038).
--
-- Same function signature as 0029/0037/0038, so CREATE OR REPLACE
-- is safe. The generic-name index from 0038 is reused.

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
  v_tier text;
  v_limit integer;
  v_filtered text;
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
  v_limit := greatest(1, least(coalesce(p_limit, 25), 100));

  -- The relevance tier, as a SQL expression over the alias f.
  v_tier := 'case'
    || ' when f.brand_norm = ' || quote_literal(v_norm_term) || ' then 0'
    || ' when f.brand_norm like ' || quote_literal(v_norm_term || '%') || ' then 1'
    || ' when lower(f.brand_name) like ' || quote_literal('% ' || v_escaped_term || '%') || ' escape ' || quote_literal('\') || ' then 2'
    || ' when f.brand_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 3'
    || ' when f.generic_norm like ' || quote_literal('%' || v_norm_term || '%') || ' then 4'
    || ' else 5 end';

  -- The rows matching the query, and each maker's share of them
  -- (not of the whole catalog: a maker strong in this generic
  -- outranks one merely big overall).
  v_filtered := 'with filtered as ('
    || 'select m.* from public.medicine_catalog m where 1 = 1'
    || v_clause
    || case when p_system is not null
      then format(' and m.system = %L', p_system)
      else '' end
    || '), manufacturer_counts as ('
    || 'select manufacturer, count(*) as brand_count from filtered group by manufacturer'
    || ') ';

  if v_is_generic then
    -- Generic query: one row per brand family (first word of the
    -- brand name), so one maker's many strengths do not fill the
    -- page. The kept row is the plain brand name, tablet form
    -- first. The outer select lists the catalog columns only —
    -- the rank columns (brand_count, relevance, generic_named)
    -- must not leak into the setof return type.
    v_sql := v_filtered
      || 'select ranked.id, ranked.system, ranked.brand_name, ranked.generic_name,'
      || ' ranked.strength, ranked.dosage_form, ranked.manufacturer, ranked.retail_price,'
      || ' ranked.use_for, ranked.source_ref, ranked.created_at,'
      || ' ranked.brand_norm, ranked.generic_norm, ranked.strength_norm,'
      || ' ranked.dosage_norm, ranked.manufacturer_norm'
      || ' from ('
      || 'select distinct on (split_part(d.brand_name, '' '', 1)) d.* from ('
      || 'select f.*, mc.brand_count, ' || v_tier || ' as relevance,'
      || ' case when f.brand_norm like ' || quote_literal(v_norm_term || '%')
      || ' then 1 else 0 end as generic_named'
      || ' from filtered f'
      || ' left join manufacturer_counts mc on mc.manufacturer = f.manufacturer'
      || ') d'
      || ' order by split_part(d.brand_name, '' '', 1),'
      || ' d.brand_count desc nulls last, d.generic_named, d.relevance,'
      || ' case when d.brand_name = split_part(d.brand_name, '' '', 1) then 0 else 1 end,'
      || ' case when d.dosage_form = ''Tablet'' then 0 else 1 end,'
      || ' d.brand_name'
      || ') ranked'
      || ' order by ranked.brand_count desc nulls last, ranked.generic_named,'
      || ' ranked.relevance, ranked.brand_name asc limit '
      || v_limit::text;
  else
    v_sql := v_filtered
      || 'select f.* from filtered f'
      || ' left join manufacturer_counts mc on mc.manufacturer = f.manufacturer'
      || ' order by ' || v_tier || ', mc.brand_count desc nulls last, f.brand_name asc limit '
      || v_limit::text;
  end if;

  return query execute v_sql;
end;
$$;

-- Callable RPCs are revoked from public and granted to authenticated
-- (the project's privilege pattern — Supabase grants EXECUTE to
-- anon/authenticated/service_role on new functions by default).
revoke all on function public.search_catalog_smart(text, text, integer) from public;
grant execute on function public.search_catalog_smart(text, text, integer) to authenticated;
