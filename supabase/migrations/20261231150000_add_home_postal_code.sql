-- supabase/migrations/20261231150000_add_home_postal_code.sql
-- Postal code for homes, and the street no longer required (the owner's
-- side, 2026-12-31): whoever doesn't want to show the exact house leaves
-- the street out, and the map shows the area.
--
-- Also tidies homes where the postal code was typed into the wrong field:
-- "71229 Leonberg" as the city, or "67678" as the street. The map lookup
-- didn't find those towns, so they were missing from "within 30 / 50 km".
-- They're looked up again (located_at empty).
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.rental_details add column if not exists postal_code text;
alter table public.rental_details drop constraint if exists rental_details_postal_code_check;
alter table public.rental_details add constraint rental_details_postal_code_check
  check (postal_code is null or postal_code ~ '^\d{5}$');
alter table public.rental_details alter column address drop not null;

-- The postal code in front of the city.
update public.rental_details d
set postal_code = substring(trim(l.city) from '^(\d{5})\s')
from public.listings l
where l.id = d.listing_id and d.postal_code is null and trim(l.city) ~ '^\d{5}\s+\S';

update public.listings
set city = regexp_replace(trim(city), '^\d{5}\s+', ''), located_at = null
where type = 'rental' and trim(city) ~ '^\d{5}\s+\S';

-- Nothing but a postal code as the street.
update public.rental_details
set postal_code = coalesce(postal_code, trim(address)), address = null
where trim(address) ~ '^\d{5}$';

update public.rental_details set address = null where trim(address) = '';

notify pgrst, 'reload schema';
