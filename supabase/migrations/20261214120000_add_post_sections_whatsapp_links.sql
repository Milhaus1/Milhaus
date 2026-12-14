-- supabase/migrations/20261214120000_add_post_sections_whatsapp_links.sql
-- Charlie's layout email (2026-12-14): organise each post into titled
-- sections instead of one block of text, put a WhatsApp button on homes,
-- and let a home link straight to the same apartment on the lister's own
-- (temporary-living company's) website.
--
-- The existing `description` column stays and becomes the first section
-- ("About the home" / "About this car" / "About us"), so every post made
-- before this keeps its text. The new sections are optional:
--   homes:      About the home | Location | Good to know
--   cars:       About this car | Features & equipment | Good to know
--   businesses: About us | Services | How to book
-- Safe to re-run.

alter table public.listings add column if not exists location_details text;
alter table public.listings add column if not exists features_text text;
alter table public.listings add column if not exists good_to_know text;

alter table public.listings drop constraint if exists listings_section_lengths;
alter table public.listings add constraint listings_section_lengths check (
  coalesce(length(location_details), 0) <= 5000
  and coalesce(length(features_text), 0) <= 10000
  and coalesce(length(good_to_know), 0) <= 5000
);

-- Homes only. The number is stored as typed ("+49 151 …"); the page
-- turns it into a wa.me link. The website link must be https.
alter table public.rental_details add column if not exists whatsapp_number text;
alter table public.rental_details add column if not exists external_url text;

alter table public.rental_details drop constraint if exists rental_details_whatsapp_number_check;
alter table public.rental_details add constraint rental_details_whatsapp_number_check
  check (whatsapp_number is null or whatsapp_number ~ '^\+?[0-9 ()/.-]{6,25}$');

alter table public.rental_details drop constraint if exists rental_details_external_url_check;
alter table public.rental_details add constraint rental_details_external_url_check
  check (external_url is null or (external_url ~ '^https://[^\s]+$' and length(external_url) <= 500));

alter table public.businesses add column if not exists services_text text;
alter table public.businesses add column if not exists how_to_book text;

alter table public.businesses drop constraint if exists businesses_section_lengths;
alter table public.businesses add constraint businesses_section_lengths check (
  coalesce(length(services_text), 0) <= 5000
  and coalesce(length(how_to_book), 0) <= 3000
);

notify pgrst, 'reload schema';
