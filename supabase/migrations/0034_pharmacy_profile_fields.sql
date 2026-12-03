-- Pharmacy profile fields (Settings → Pharmacy profile): drug license
-- number, proprietor name, email and opening hours. All optional — the
-- Owner fills them in when the pharmacy has them. The drug license,
-- proprietor and email appear on invoices when set; opening hours
-- stays on the profile. No RLS change: the row-level
-- organizations_update_owner policy (migration 0001) already governs
-- updates to this row, and no new table is created.
alter table public.organizations
  add column if not exists drug_license_no text,
  add column if not exists proprietor_name text,
  add column if not exists email text,
  add column if not exists opening_hours text;
