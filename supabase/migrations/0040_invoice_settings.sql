-- Invoice settings (Settings → Invoice): which lines appear on the
-- invoice, screen and PDF. One JSONB column; missing keys fall back
-- to the code defaults (src/lib/invoice-settings.ts), so old rows
-- ({} or NULL) behave as the invoice the user already has:
-- proprietor and email OFF, the rest ON. The pharmacy name is
-- always shown and has no switch. No RLS change: the row-level
-- organizations_update_owner policy (migration 0001) already
-- governs updates to this row, and no new table is created.
alter table public.organizations
  add column if not exists invoice_settings jsonb not null default '{}'::jsonb;
