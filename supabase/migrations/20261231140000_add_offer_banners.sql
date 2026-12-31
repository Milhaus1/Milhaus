-- supabase/migrations/20261231140000_add_offer_banners.sql
-- Special Offers as wide banners (the owner's side, 2026-12-31). Every ad
-- there has the same shape and is put together from a logo, a photo, one
-- sentence and a button in the company's own colors, so no designer is
-- needed. `banner` holds those parts (see src/lib/ad-banner.ts); it's empty
-- for a finished picture, which stays in image_url. `industry` is what
-- visitors filter by on /offers.
--
-- Run this in the Supabase SQL Editor BEFORE deploying the code.
-- Safe to run more than once.

alter table public.ad_slots add column if not exists banner jsonb;
alter table public.ad_slots add column if not exists industry text;

notify pgrst, 'reload schema';
