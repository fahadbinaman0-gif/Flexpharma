-- 0051: pieces-per-strip default for existing medicines
-- (owner 2026-12-19: "catalog theke auto bosiye dao, vul hole
-- ami thik korbo").
--
-- The DGDA catalog (BDMedData) has no pack-size field, so there
-- is nothing to copy from it. Tablet/capsule strips in
-- Bangladesh most commonly hold 10 pieces, so existing
-- tablet/capsule medicines with an EMPTY pack_size start at
-- "10"; the owner edits exceptions (7/14/15/24...) per medicine.
-- Only empty values are filled — a pack_size the owner already
-- set is never overwritten. Other forms (syrup, injection,
-- cream, vaginal tablet...) stay empty = plain piece price.

update public.medicines
set pack_size = '10'
where (pack_size is null or btrim(pack_size) = '')
  and dosage_form ~* '(tablet|capsule|caplet)'
  and dosage_form !~* '(vaginal|pessar|suppositor)';
