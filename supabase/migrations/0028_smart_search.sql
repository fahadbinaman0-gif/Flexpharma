-- Migration 0028: smart catalog search (2026-12-01).
--
-- People type a medicine the way they say it: "napa 500",
-- "paracetamol 500mg", "napa extra". The old search did one
-- ilike on brand/generic for the whole typed string, so "napa 500"
-- matched nothing (no single field holds "napa 500").
--
-- The new search splits the typed text into words and requires EVERY
-- word to appear somewhere — brand, generic, strength, dosage form or
-- manufacturer — ignoring case, spaces and punctuation, so "500mg"
-- matches a stored strength of "500 mg". The same rules live in
-- src/lib/search.ts for the pharmacy's own medicines (filtered in
-- the browser); this RPC is the database side for the 51,695-row
-- catalog, which cannot be shipped to the browser.

-- Normalizer shared by the search: lowercase, keep letters/digits only.
create or replace function public.norm_search_text(p_value text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(coalesce(p_value, '')), '[^a-z0-9]', '', 'g');
$$;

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

  -- Every word must match at least one field (AND across words,
  -- OR across fields). Tokens come from the split above, so they hold
  -- only [a-z0-9] and cannot smuggle LIKE wildcards in.
  foreach v_token in array v_tokens loop
    v_clause := v_clause || format(
      ' and (norm_search_text(brand_name) like %1$L'
      ' or norm_search_text(generic_name) like %1$L'
      ' or norm_search_text(strength) like %1$L'
      ' or norm_search_text(dosage_form) like %1$L'
      ' or norm_search_text(manufacturer) like %1$L)',
      '%' || v_token || '%'
    );
  end loop;

  v_sql := 'select * from public.medicine_catalog where 1 = 1'
    || v_clause
    || case when p_system is not null
      then format(' and system = %L', p_system)
      else '' end
    || ' order by brand_name asc limit '
    || greatest(1, least(coalesce(p_limit, 25), 100))::text;

  return query execute v_sql;
end;
$$;

-- Callable RPCs are revoked from public and granted to authenticated
-- (the project's privilege pattern — Supabase grants EXECUTE to
-- anon/authenticated/service_role on new functions by default).
revoke all on function public.norm_search_text(text) from public;
revoke all on function public.search_catalog_smart(text, text, integer) from public;
grant execute on function public.search_catalog_smart(text, text, integer) to authenticated;
