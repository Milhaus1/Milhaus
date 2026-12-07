-- supabase/migrations/20261207150000_add_car_mileage_unit.sql
-- Which unit a car's mileage was entered in (Terry, 2026-12-07). Every car
-- is shown in miles — dealers such as UCG list even EU-spec cars in miles
-- converted from km — so km entries are converted for display, and miles
-- entries show exactly as typed (whole km → whole miles always gives back
-- the original). mileage_km stays the one stored figure, so sorting and
-- filters keep working; this column lets the edit form show the number
-- in the unit it was typed in.
--
-- Safe to run more than once.

alter table public.car_details
  add column if not exists mileage_unit text not null default 'km';

alter table public.car_details drop constraint if exists car_details_mileage_unit_check;
alter table public.car_details
  add constraint car_details_mileage_unit_check check (mileage_unit in ('km', 'mi'));
