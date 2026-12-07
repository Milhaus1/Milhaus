-- supabase/migrations/20261207120000_add_car_feed_ids.sql
-- Bulk car upload (Terry, 2026-12-07: "for anyone wanting to use JSON to
-- enter mass numbers of ads … each ad is a separate charge"; the file
-- format is docs/car-feed.md). Each uploaded car keeps the dealer's own
-- stock number, so uploading the same car again updates its ad instead
-- of posting (and charging for) a second one.
--
-- Safe to run more than once.

alter table public.listings
  -- The dealer's stock number from the uploaded file. Null for every car
  -- posted through the normal form.
  add column if not exists feed_id text,
  -- The photo links the file gave last time. The photos themselves are
  -- copied into Milhaus' own storage; this is only so an unchanged list
  -- isn't downloaded again on every re-upload.
  add column if not exists feed_photo_urls text[] not null default '{}';

-- One ad per stock number per dealer.
create unique index if not exists listings_owner_feed_id_key
  on public.listings (owner_id, feed_id)
  where feed_id is not null;
