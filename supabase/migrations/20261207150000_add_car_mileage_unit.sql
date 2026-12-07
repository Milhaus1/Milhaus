-- supabase/migrations/20261207150000_add_car_mileage_unit.sql
-- Which unit a car's mileage is shown in (Terry, 2026-12-07: dealers such
-- as UCG list every car in miles — even EU-spec cars, whose km they
-- convert — so turning their miles into km on Milhaus would show a
-- different number from their own ads). mileage_km stays the one stored
-- figure, so sorting and filters keep working; the site shows it in this
-- unit: whole km → whole miles always gives back the dealer's number.
--
-- Safe to run more than once.

alter table public.car_details
  add column if not exists mileage_unit text not null default 'km';

alter table public.car_details drop constraint if exists car_details_mileage_unit_check;
alter table public.car_details
  add constraint car_details_mileage_unit_check check (mileage_unit in ('km', 'mi'));
