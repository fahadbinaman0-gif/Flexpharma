-- ---------------------------------------------------------------------------
-- Migration 0023 — Phase 15 (Medicine catalog import): Bangladesh medicine
-- reference catalog.
--
-- Source: BDMedData (Shakib Absar, Iftekhar Ahmed, Shadman Sakib, 2025),
-- 51,755 medicines registered with Bangladesh's Directorate General of
-- Drug Administration (DGDA), scraped from the DGDA public registry and
-- published on Kaggle, licensed CC BY 4.0 (use with attribution).
-- Downloaded 2026-12-01 from Kaggle (no login needed for this public
-- dataset). Five JSON files: allopathic (35,015), ayurvedic (5,138),
-- herbal (858), homeopathic_and_biochemic (2,481 in the file — the
-- Kaggle page says 3,481, the file holds fewer), unani (8,263).
-- After dropping 3 rows with no brand name and 57 exact duplicates
-- the import loads 51,695 rows (verified by the --dry-run).
--
-- The catalog is GLOBAL reference data: it carries no organization_id.
-- Pharmacies never edit it — an owner copies a row into their own
-- medicines table (data_source = 'catalog'). The DGDA retail price is
-- reference info only; a pharmacy always sets its own batch prices.
-- Non-allopathic files have no separate strength or price: their
-- "Generic Name and Strength" goes into generic_name and strength
-- stays null; retail_price stays null. A retail price of 'N/A' or 0
-- is stored as null (0 is not a real price).
--
-- RLS: any signed-in user may read the catalog; there is no insert /
-- update / delete policy, so only the service role (the one-time
-- import script) can write it.
-- ---------------------------------------------------------------------------

create table public.medicine_catalog (
  id uuid primary key default gen_random_uuid(),
  system text not null check (system in ('allopathic', 'ayurvedic', 'herbal', 'homeopathic_biochemic', 'unani')),
  brand_name text not null,
  generic_name text,
  strength text,
  dosage_form text,
  manufacturer text,
  retail_price numeric(12, 2),
  use_for text check (use_for is null or use_for in ('Human', 'Animal')),
  source_ref text,
  created_at timestamptz not null default now()
);

comment on table public.medicine_catalog is 'Bangladesh medicine reference catalog from BDMedData (DGDA registry, CC BY 4.0, Shakib Absar et al. 2025). Read-only for pharmacies; owners copy rows into their own medicines table.';

-- Same product from the same maker, once: the import script dedupes
-- on these columns first; the index is the safety net.
create unique index idx_medicine_catalog_unique
  on public.medicine_catalog (system, brand_name, generic_name, strength, dosage_form, manufacturer);
create index idx_medicine_catalog_brand
  on public.medicine_catalog (brand_name);
create index idx_medicine_catalog_generic
  on public.medicine_catalog (generic_name);

alter table public.medicine_catalog enable row level security;

create policy "catalog_select_authenticated"
  on public.medicine_catalog
  for select
  to authenticated
  using (true);
