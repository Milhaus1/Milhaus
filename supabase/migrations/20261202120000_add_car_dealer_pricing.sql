-- supabase/migrations/20261202120000_add_car_dealer_pricing.sql
-- The fields a car dealer wants on an ad (Charlie, 2026-12-01, passing on
-- what Bavarian Motor Cars asked for): new or used, packages, the
-- original price, the savings and the "out the door" price. The asking
-- price stays in listings.price_eur_month (US dollars for cars, despite
-- the name). The savings are never stored: the site works them out as
-- original price minus asking price, so the two can't disagree.
--
-- All optional: a family selling their own car fills in none of them.
--
-- `condition` uses the same column name as product_details.condition on
-- purpose, so src/lib/listings.ts (mapRow) reads both into
-- Listing.condition without a second field.
--
-- Safe to run more than once.

alter table public.car_details
  add column if not exists condition text,
  -- One package per entry, in the dealer's order ("M Sport Package",
  -- "Premium Package"…).
  add column if not exists packages text[] not null default '{}',
  -- The car's price before the dealer's discount (MSRP / list price).
  add column if not exists original_price integer,
  -- Everything the buyer pays: price plus fees, registration, etc.
  add column if not exists out_the_door_price integer;

alter table public.car_details drop constraint if exists car_details_condition_check;
alter table public.car_details
  add constraint car_details_condition_check check (condition is null or condition in ('new', 'used'));

alter table public.car_details drop constraint if exists car_details_original_price_check;
alter table public.car_details
  add constraint car_details_original_price_check check (original_price is null or original_price >= 0);

alter table public.car_details drop constraint if exists car_details_out_the_door_price_check;
alter table public.car_details
  add constraint car_details_out_the_door_price_check check (out_the_door_price is null or out_the_door_price >= 0);
